// Bake the canonical MACC curve from Supabase (the measure-notation authority graph)
// into data/<country>/model.data.json — the static dataset the chart/drill-down read.
//
// This replaces the Excel ETL as the source of truth for the CURVE (projects + totals):
// every bar is now a published measure document, computed through the same pure-TS calc
// core the MCP/editor use, so an MCP edit becomes visible after a rebuild (Plan 1A).
// The UI-config blocks (assumptions/sliders, sector palette, emissions meta) are carried
// over from the existing dataset — they are app config, not curve data.
//
//   npx tsx scripts/bake-from-supabase.ts --check   # report + parity, no write
//   npx tsx scripts/bake-from-supabase.ts           # write model.data.json, bundles, fingerprint.json
//   npx tsx scripts/bake-from-supabase.ts --offline # rebake from the committed bundle (no network)
//
// `--offline` re-runs the same bake over the measure documents + library already committed
// in data/<country>/measures.bundle.json, so anyone can reproduce the curve from the repo
// alone (and the bake can be re-run while Supabase is unreachable).
//
// Reads Supabase with the public anon key (graph tables + published measures are
// world-readable per the 0007/0011 RLS), so the CF Pages build needs no secret. A
// service-role key (.env.supabase.local) is accepted as a fallback for local runs;
// either way the curve is filtered to scope==='published' deterministically.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadLibrary, loadMeasures } from '../src/lib/measure/load-supabase';
import { compute } from '../src/lib/measure/compute';
import { validate } from '../src/lib/measure/validate';
import type { Library, Measure } from '../src/lib/measure/schema';
import type { Assumption, Dataset, Fingerprint, MaccPoint } from '../data/schema';
import { computeModelVersion } from './model-version';

const REPO = new URL('..', import.meta.url);
const country = 'kz';
const checkOnly = process.argv.includes('--check');
const offline = process.argv.includes('--offline');

/** One horizon for the whole curve (decision Q5): every bar is abatement in HORIZON_YEAR
 *  against the BASELINE inventory. A measure without `horizon_year` is stamped with it. */
const HORIZON_YEAR = 2035;
const BASELINE = { year: 2022, source: 'UNFCCC BTR1' } as const;

/** Stamp the curve horizon onto a measure document, keeping key order (right after `scope`). */
function withHorizon(m: Measure): Measure {
  if (m.horizon_year !== undefined) return m;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(m)) {
    out[k] = v;
    if (k === 'scope') out.horizon_year = HORIZON_YEAR;
  }
  if (!('horizon_year' in out)) out.horizon_year = HORIZON_YEAR;
  return out as unknown as Measure;
}

function envFrom(file: string): Record<string, string> {
  try {
    const raw = readFileSync(new URL(file, REPO), 'utf8');
    const out: Record<string, string> = {};
    for (const line of raw.split('\n')) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m) out[m[1]] = m[2].trim();
    }
    return out;
  } catch {
    return {};
  }
}

// The public curve is the `published` measures only; drafts are baked into a separate
// preview bundle (measures.preview.json) that no page imports. The bake reads with a
// service-role key so the preview sees drafts (anon-invisible per RLS). When no creds are present
// (a contributor's machine, or a build without the secret) the bake is SKIPPED and the
// committed model.data.json snapshot is used as-is — so the static build never depends
// on backend reachability (principle #1). On CF Pages the secret is set, so the curve
// is rebuilt fresh from Supabase on every deploy (an MCP edit ⇒ next build shows it).
function makeClient(): SupabaseClient | null {
  const svc = envFrom('.env.supabase.local');
  const url = process.env.SUPABASE_URL || svc.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || envFrom('.env.local').NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || svc.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

/** kz-N → numeric MaccPoint id; non-numeric suffixes hash to a stable high id. */
function numericId(id: string): number {
  const m = id.match(/(\d+)$/);
  return m ? Number(m[1]) : 1_000_000 + (parseInt(createHash('sha1').update(id).digest('hex').slice(0, 6), 16) % 1_000_000);
}

function toPoint(measure: Measure, library: Library): MaccPoint {
  const c = compute(measure, library);
  return {
    id: numericId(measure.id),
    sector: c.sector,
    variant: null,
    name: c.name,
    capex: c.capex,
    opex: c.opex,
    durationYrs: c.durationYrs,
    abatementKt: c.abatementKt,
    npv: c.npv,
    discCo2Kt: c.discCo2Kt,
    mac: c.mac,
    cumAbatementStartKt: 0,
    cumAbatementEndKt: 0,
    capexItems: c.capexItems,
    opexItems: c.opexItems,
    physicalItems: c.physicalItems,
    localInputs: c.localInputs,
    horizonYear: measure.horizon_year ?? HORIZON_YEAR,
  };
}

function buildTotals(projects: MaccPoint[]): Dataset['totals'] {
  const capexMUsd = projects.reduce((s, p) => s + p.capex, 0);
  const abatementKt = projects.reduce((s, p) => s + p.abatementKt, 0);
  const npvMUsd = projects.reduce((s, p) => s + p.npv, 0);
  const discCo2Kt = projects.reduce((s, p) => s + p.discCo2Kt, 0);
  const noRegretsAbatementKt = projects.filter((p) => p.mac < 0).reduce((s, p) => s + p.abatementKt, 0);
  return {
    capexMUsd,
    abatementKt,
    npvMUsd,
    discCo2Kt,
    weightedAvgMac: discCo2Kt === 0 ? 0 : (npvMUsd / discCo2Kt) * 1000,
    noRegretsAbatementKt,
  };
}

const SCALARS: Array<keyof MaccPoint> = ['mac', 'abatementKt', 'capex', 'opex', 'npv', 'discCo2Kt'];

/**
 * The globally-editable unit-CAPEX panel, derived from the library technologies the
 * curve's measures actually create. In the measure world a "global unit CAPEX" IS a
 * `technology.capex_ud`; editing it shifts every measure that builds that technology.
 * The override cell is `obj:<techId>#capex_ud`, which measure-recalc applies to the
 * library at runtime. (The old Excel `MACC!E45…E57` knobs are retired — several had no
 * faithful single-technology equivalent in the notation.)
 */
function capexAssumptions(measures: Measure[], library: Library): Assumption[] {
  const seen = new Set<string>();
  const out: Assumption[] = [];
  for (const m of measures) {
    for (const o of m.created_technologies ?? []) {
      const ref = o.technology_ref;
      if (seen.has(ref)) continue;
      const t = library.technologies[ref];
      if (!t || typeof t.capex_ud !== 'number') continue;
      seen.add(ref);
      out.push({
        key: ref,
        cell: `obj:${ref}#capex_ud`,
        label: t.name,
        value: t.capex_ud,
        unit: t.capex_ud_unit ?? '',
        group: 'capex_unit',
        isLever: false,
      });
    }
  }
  out.sort((a, b) =>
    (a.label.en || a.label.ru).localeCompare(b.label.en || b.label.ru)
    || a.key.localeCompare(b.key, 'en', { numeric: true }));
  return out;
}

/** Per-measure scalar parity vs the existing (Excel-derived) dataset. Returns lines to report. */
function parity(baked: MaccPoint[], prevPath: URL): { lines: string[]; mismatches: number; droppedIds: number[]; newIds: number[] } {
  const prev: Dataset = JSON.parse(readFileSync(prevPath, 'utf8'));
  const prevById = new Map(prev.projects.map((p) => [p.id, p]));
  const bakedById = new Map(baked.map((p) => [p.id, p]));
  const lines: string[] = [];
  let mismatches = 0;
  for (const p of baked) {
    const o = prevById.get(p.id);
    if (!o) continue;
    for (const k of SCALARS) {
      const a = p[k] as number;
      const b = o[k] as number;
      const tol = 1e-4 * (1 + Math.abs(b));
      if (Math.abs(a - b) > tol) {
        mismatches++;
        lines.push(`  Δ id ${p.id}.${String(k)}: baked ${a} vs prev ${b}`);
      }
    }
  }
  const droppedIds = prev.projects.filter((p) => !bakedById.has(p.id)).map((p) => p.id);
  const newIds = baked.filter((p) => !prevById.has(p.id)).map((p) => p.id);
  const pt = buildTotals(baked);
  for (const k of Object.keys(prev.totals) as Array<keyof Dataset['totals']>) {
    lines.push(`  totals.${k}: baked ${(pt[k] as number).toFixed(2)} vs prev ${(prev.totals[k] as number).toFixed(2)}`);
  }
  return { lines, mismatches, droppedIds, newIds };
}

interface Source { library: Library; measures: Measure[]; label: string }

/** Why a `published` measure must not be on the public curve, or null when it may. */
function publishBlocker(m: Measure, library: Library): string | null {
  let capex: number;
  try {
    capex = compute(m, library).capex;
  } catch (e) {
    return `does not compute: ${e instanceof Error ? e.message : String(e)}`;
  }
  if (Math.abs(capex) < 1e-9) return 'CAPEX = 0';
  try {
    const v = validate(m, library, []);
    if (!v.eligibleForModel) return `not model-eligible (${v.missing.join('; ') || 'gating check failed'})`;
  } catch (e) {
    return `validate failed: ${e instanceof Error ? e.message : String(e)}`;
  }
  return null;
}

/** The committed bake inputs: measure documents + library from the bundle(s) in data/<country>/. */
function loadCommitted(): Source {
  const files = ['measures.bundle.json', 'measures.preview.json']
    .map((f) => new URL(`data/${country}/${f}`, REPO))
    .filter((u) => existsSync(u));
  const bundles = files.map((u) => JSON.parse(readFileSync(u, 'utf8')) as { library: Library; measures: Measure[] });
  const byId = new Map<string, Measure>();
  for (const b of bundles) for (const m of b.measures) byId.set(m.id, m);
  return { library: bundles[0].library, measures: [...byId.values()], label: 'committed bundle' };
}

async function loadSource(): Promise<Source | null> {
  if (offline) return loadCommitted();
  const db = makeClient();
  if (!db) return null;
  return { library: await loadLibrary(db), measures: await loadMeasures(db), label: 'Supabase' };
}

async function main(): Promise<number> {
  let src: Source | null;
  try {
    src = await loadSource();
  } catch (e) {
    // A paused or unreachable backend must not break the build: the committed snapshot stays.
    if (offline) throw e;
    console.warn(`bake-from-supabase: Supabase unreachable (${(e as Error).message}) — keeping committed model.data.json snapshot.`);
    return 0;
  }
  if (!src) {
    console.log('bake-from-supabase: no Supabase creds (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY) — keeping committed model.data.json snapshot. (`--offline` rebakes from the committed bundle.)');
    return 0;
  }
  const library = src.library;
  // Measures in natural id order (kz-1, kz-2, …, kz-10): a git tree of one file per measure
  // has no row order, so the bundles must not depend on the order a source returns them in.
  const all = src.measures
    .map(withHorizon)
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  const offHorizon = all.filter((m) => m.horizon_year !== HORIZON_YEAR);
  if (offHorizon.length) {
    console.warn(`WARNING: measures off the ${HORIZON_YEAR} horizon: ${offHorizon.map((m) => `${m.id}=${m.horizon_year}`).join(', ')}`);
  }
  // W1d guard: a measure marked published reaches the public curve only if it computes, is
  // model-eligible (validate → готово) and has a non-zero CAPEX. kz-27 was published with
  // CAPEX = 0 once; anything like it is held back into the preview with the reason.
  const heldBack: Array<{ id: string; reason: string }> = [];
  const published: Measure[] = [];
  for (const m of all.filter((x) => x.scope === 'published')) {
    const reason = publishBlocker(m, library);
    if (reason) heldBack.push({ id: m.id, reason });
    else published.push(m);
  }
  if (heldBack.length) {
    console.warn(`WARNING: published but held back from the public curve: ${heldBack.map((h) => `${h.id} (${h.reason})`).join('; ')}`);
  }
  const heldIds = new Set(heldBack.map((h) => h.id));
  const drafts = all.filter((m) => m.scope !== 'published' || heldIds.has(m.id));

  // Public curve = `published` only (W1c). Drafts go to the preview bundle below — they are
  // not anchored in the published version and never reach the page.
  const onCurve = published;
  const projects = onCurve.map((m) => toPoint(m, library)).sort((a, b) => a.mac - b.mac);
  let cum = 0;
  for (const p of projects) {
    p.cumAbatementStartKt = cum;
    cum += p.abatementKt;
    p.cumAbatementEndKt = cum;
  }
  const totals = buildTotals(projects);

  const prevPath = new URL(`data/${country}/model.data.json`, REPO);
  const prev: Dataset = JSON.parse(readFileSync(prevPath, 'utf8'));

  console.log(`Loaded from ${src.label}: ${all.length} measures (${published.length} published, ${drafts.length} draft)`);
  if (drafts.length) console.log(`Drafts → preview bundle (not on the public curve): ${drafts.map((m) => m.id).join(', ')}`);
  console.log(`Curve: ${projects.length} bars · total abatement ${totals.abatementKt.toFixed(0)} kt · wavg MAC ${totals.weightedAvgMac.toFixed(2)} · no-regrets ${totals.noRegretsAbatementKt.toFixed(0)} kt`);

  const { lines, mismatches, droppedIds, newIds } = parity(projects, prevPath);
  console.log(`\nParity vs Excel-derived dataset (${prev.projects.length} bars):`);
  if (droppedIds.length) console.log(`  dropped (in Excel, not on baked curve): ids ${droppedIds.join(', ')}`);
  if (newIds.length) console.log(`  new (on baked curve, not in Excel): ids ${newIds.join(', ')}`);
  console.log(`  per-measure scalar mismatches (shared ids): ${mismatches}`);
  for (const l of lines) console.log(l);

  // The one model version (W1e): hash of the committed bake inputs + the baked curve. The same
  // string goes into model.data.json, both bundles and fingerprint.json.
  const { modelVersion, inputsSha256, curveSha256 } = computeModelVersion(country, library, published, projects);

  // Levers + emission-factor assumptions are app config (carried over); the unit-CAPEX
  // panel is regenerated from the library so it edits real technology.capex_ud values.
  const assumptions: Assumption[] = [
    ...prev.assumptions.filter((a) => a.group !== 'capex_unit'),
    ...capexAssumptions(onCurve, library),
  ];

  const dataset: Dataset = {
    schemaVersion: prev.schemaVersion,
    country,
    modelVersion,
    meta: {
      ...prev.meta,
      // An offline rebake reproduces the committed snapshot, so it keeps its source + date.
      sourceFile: offline ? prev.meta.sourceFile : 'supabase:measures+graph',
      sourceDate: offline ? prev.meta.sourceDate : new Date().toISOString().slice(0, 10),
      horizonYear: HORIZON_YEAR,
      baselineYear: BASELINE.year,
      baselineSource: BASELINE.source,
    },
    sectors: prev.sectors,
    assumptions,
    projects,
    totals,
  };

  // The client recompute bundle: the published measure set + library, so the slider/override
  // recompute runs the SAME pure-TS calc core over the baked data (no Excel engine, no
  // backend at runtime). Committed + refreshed here so the static core stays offline-safe.
  const bundlePath = new URL(`data/${country}/measures.bundle.json`, REPO);
  const bundle = { country, modelVersion, library, measures: onCurve };

  // Draft preview: the measures not on the public curve, with their computed bars for
  // inspection. Shares the library of measures.bundle.json (not duplicated). No page imports it.
  const previewPath = new URL(`data/${country}/measures.preview.json`, REPO);
  const previewBars: MaccPoint[] = [];
  const uncomputable: string[] = [];
  for (const m of drafts) {
    try { previewBars.push(toPoint(m, library)); } catch { uncomputable.push(m.id); }
  }
  previewBars.sort((a, b) => a.mac - b.mac);
  const preview = {
    country,
    modelVersion,
    status: 'draft preview — NOT part of the published curve and not anchored by its modelVersion; library = measures.bundle.json',
    measures: drafts,
    projects: previewBars,
    uncomputable,
    heldBack,
  };

  // fingerprint.json — the curve's identity card. The Excel workbook is listed as provenance
  // only; its own id (`excelVersion`) is never presented as the model version.
  const excel = JSON.parse(readFileSync(new URL(`data/${country}/model.excel.json`, REPO), 'utf8')) as {
    excelVersion: string;
    excelFingerprint: { sourceFile: string; sourceSha256: string; sourceDate: string };
  };
  const fingerprintPath = new URL(`data/${country}/fingerprint.json`, REPO);
  const fingerprint: Fingerprint = {
    modelVersion,
    country,
    sourceFile: dataset.meta.sourceFile,
    sourceDate: dataset.meta.sourceDate,
    horizonYear: HORIZON_YEAR,
    baselineYear: BASELINE.year,
    baselineSource: BASELINE.source,
    inputsSha256,
    curveSha256,
    publishedMeasures: published.map((m) => m.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    previewMeasures: drafts.map((m) => m.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    excelProvenance: {
      file: `docs/research/macc-kz-2026-05/${excel.excelFingerprint.sourceFile}`,
      sha256: excel.excelFingerprint.sourceSha256,
      sourceDate: excel.excelFingerprint.sourceDate,
      excelVersion: excel.excelVersion,
      role: 'provenance of the seeded measures; not in the build path; pinned by measure-golden via model.excel.json',
    },
    display: `Model ${modelVersion} · abatement in ${HORIZON_YEAR} vs ${BASELINE.year} BTR1 · baked ${dataset.meta.sourceDate}`,
  };
  console.log(`modelVersion ${modelVersion} (inputs ${inputsSha256.slice(0, 12)} · curve ${curveSha256.slice(0, 12)})`);

  if (checkOnly) {
    console.log('\n--check: no files written.');
    return 0;
  }
  writeFileSync(prevPath, JSON.stringify(dataset, null, 2) + '\n', 'utf8');
  writeFileSync(bundlePath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
  writeFileSync(previewPath, JSON.stringify(preview, null, 2) + '\n', 'utf8');
  writeFileSync(fingerprintPath, JSON.stringify(fingerprint, null, 2) + '\n', 'utf8');
  console.log(`\nWrote ${prevPath.pathname} — modelVersion ${modelVersion}`);
  console.log(`Wrote ${bundlePath.pathname} — ${onCurve.length} published measures + library`);
  console.log(`Wrote ${previewPath.pathname} — ${drafts.length} drafts (preview, not on the page)`);
  return 0;
}

main().then((c) => process.exit(c)).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
