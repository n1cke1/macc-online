// Invariants of the committed public curve — `npm run curve-invariants`.
// Plain TS, no framework; exits non-zero on failure. Pins what a reader of the curve relies on:
//   • one horizon: every bar and every measure document is abatement in 2035 vs the 2022 BTR1 baseline;
//   • the public curve + bundle hold published measures only; drafts live in the preview bundle.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { Dataset } from '../data/schema';
import type { Library, Measure } from '../src/lib/measure/schema';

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
const preview = read<{ modelVersion: string; measures: Measure[]; projects: Array<{ id: number }> }>('data/kz/measures.preview.json');
const draftIds = new Set(preview.measures.map((m) => m.id));
const numericId = (id: string) => Number(id.match(/(\d+)$/)?.[1]);
ok(bundle.measures.every((m) => m.scope === 'published'), `public bundle: every measure published (${bundle.measures.length})`);
ok(bundle.measures.every((m) => !draftIds.has(m.id)), 'public bundle has no draft ids');
ok(preview.measures.every((m) => m.scope !== 'published'), `preview bundle: drafts only (${[...draftIds].join(', ')})`);
ok(data.projects.length === bundle.measures.length, `curve bars = published measures (${data.projects.length})`);
ok(data.projects.every((p) => !preview.measures.some((m) => numericId(m.id) === p.id)), 'no draft bar on the public curve');
// The preview must never reach the page: nothing under app/ or src/ may import it.
const importers = execSync(`grep -rlE "(from|import\\()\\s*['\\"][^'\\"]*measures\\.preview" app src || true`, { cwd: new URL('..', import.meta.url) }).toString().trim();
ok(importers === '', `no app/src module imports measures.preview.json${importers ? ` (${importers})` : ''}`);

console.log(failures ? `\nFAIL (${failures})` : '\nPASS');
process.exit(failures ? 1 : 0);
