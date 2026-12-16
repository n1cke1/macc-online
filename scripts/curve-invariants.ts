// Invariants of the committed public curve — `npm run curve-invariants`.
// Plain TS, no framework; exits non-zero on failure. Pins what a reader of the curve relies on:
//   • one horizon: every bar and every measure document is abatement in 2035 vs the 2022 BTR1 baseline;
//   • the public curve + bundle hold published measures only; drafts live in the preview bundle;
//   • no published measure has CAPEX = 0, and every one is model-eligible (kz-27 class, W1d);
//   • one model version: the same `modelVersion` in every file that carries one, recomputable
//     from the committed inputs (W1e; see TRUST.md).
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import type { Dataset, Fingerprint } from '../data/schema';
import { computeModelVersion } from './model-version';
import type { Library, Measure } from '../src/lib/measure/schema';
import { compute } from '../src/lib/measure/compute';
import { validate } from '../src/lib/measure/validate';

const read = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')) as T;
const data = read<Dataset>('data/kz/model.data.json');
const bundle = read<{ modelVersion: string; library: Library; measures: Measure[] }>('data/kz/measures.bundle.json');

let failures = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`  ${cond ? '✓' : '✗'} ${msg}`);
  if (!cond) failures++;
};

console.log('horizon');
ok(data.meta.horizonYear === 2035, `meta.horizonYear = 2035 (${data.meta.horizonYear})`);
ok(data.meta.baselineYear === 2022 && data.meta.baselineSource === 'UNFCCC BTR1',
  `baseline = 2022 UNFCCC BTR1 (${data.meta.baselineYear} ${data.meta.baselineSource})`);
ok(data.projects.every((p) => p.horizonYear === 2035), 'every bar has horizonYear 2035');
ok(bundle.measures.every((m) => m.horizon_year === 2035), 'every bundled measure has horizon_year 2035');

console.log('published only (drafts in the preview bundle)');
const preview = read<{ modelVersion: string; measures: Measure[]; projects: Array<{ id: number }>; heldBack: Array<{ id: string }> }>('data/kz/measures.preview.json');
const heldIds = new Set(preview.heldBack.map((h) => h.id));
const draftIds = new Set(preview.measures.map((m) => m.id));
const numericId = (id: string) => Number(id.match(/(\d+)$/)?.[1]);
ok(bundle.measures.every((m) => m.scope === 'published'), `public bundle: every measure published (${bundle.measures.length})`);
ok(bundle.measures.every((m) => !draftIds.has(m.id)), 'public bundle has no draft ids');
ok(preview.measures.every((m) => m.scope !== 'published' || heldIds.has(m.id)),
  `preview bundle: drafts or held-back only (${[...draftIds].join(', ')})`);
ok(data.projects.length === bundle.measures.length, `curve bars = published measures (${data.projects.length})`);
ok(data.projects.every((p) => !preview.measures.some((m) => numericId(m.id) === p.id)), 'no draft bar on the public curve');
// The preview must never reach the page: nothing under app/ or src/ may import it.
const importers = execSync(`grep -rlE "(from|import\\()\\s*['\\"][^'\\"]*measures\\.preview" app src || true`, { cwd: new URL('..', import.meta.url) }).toString().trim();
ok(importers === '', `no app/src module imports measures.preview.json${importers ? ` (${importers})` : ''}`);

console.log('no CAPEX = 0, every published measure eligible');
ok(data.projects.every((p) => Math.abs(p.capex) > 1e-9), 'no bar on the public curve has CAPEX = 0');
const ineligible = bundle.measures.filter((m) => !validate(m, bundle.library, []).eligibleForModel).map((m) => m.id);
ok(ineligible.length === 0, `every published measure is model-eligible${ineligible.length ? ` (not: ${ineligible.join(', ')})` : ''}`);
const zeroCapex = bundle.measures.filter((m) => Math.abs(compute(m, bundle.library).capex) < 1e-9).map((m) => m.id);
ok(zeroCapex.length === 0, `no published measure computes CAPEX = 0${zeroCapex.length ? ` (${zeroCapex.join(', ')})` : ''}`);
const kz27 = preview.measures.find((m) => m.id === 'kz-27');
ok(!bundle.measures.some((m) => m.id === 'kz-27') && kz27?.scope === 'draft', 'kz-27 stays a draft, off the public curve');

console.log('one model version');
const fingerprint = read<Fingerprint>('data/kz/fingerprint.json');
const mv = data.modelVersion;
ok([fingerprint.modelVersion, bundle.modelVersion, preview.modelVersion].every((v) => v === mv),
  `model.data / fingerprint / bundle / preview share ${mv}`);
const carriers = readdirSync(new URL('../data/kz/', import.meta.url))
  .filter((f) => f.endsWith('.json'))
  .filter((f) => 'modelVersion' in read<Record<string, unknown>>(`data/kz/${f}`))
  .sort();
ok(carriers.join(',') === 'fingerprint.json,measures.bundle.json,measures.preview.json,model.data.json',
  `only the bake's files carry a modelVersion (${carriers.join(', ')})`);
const re = computeModelVersion('kz', bundle.library, bundle.measures, data.projects);
ok(re.modelVersion === mv && re.inputsSha256 === fingerprint.inputsSha256 && re.curveSha256 === fingerprint.curveSha256,
  `modelVersion recomputes from the committed bundle + curve (${re.modelVersion})`);
ok(!/^kz-[0-9a-f]{12}$/.test(fingerprint.excelProvenance.excelVersion) && fingerprint.excelProvenance.excelVersion.startsWith('xlsx-'),
  `the Excel id is labelled as such (${fingerprint.excelProvenance.excelVersion}), not as a model version`);

console.log(failures ? `\nFAIL (${failures})` : '\nPASS');
process.exit(failures ? 1 : 0);
