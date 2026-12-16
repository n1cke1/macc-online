// W4a1 — `kgn:<cc>#<key>` refs (Koregen platform numbers). `npm run kgn-test`; exits non-zero on failure.
// Asserts: the resolver and resolve_ref read `library.platform`; an unknown key, a foreign country,
// a malformed ref and a library without the section each fail with a clear message; the dimensional
// check takes the row's unit; swapping `res:coal#ef` for a `kgn:` row of the same value keeps the result.
import { library as seedLibrary, getSeedMeasure } from '../src/lib/measure/library';
import { compute, discountRateOf, makeResolver, resolveRefDetail, withDiscountRate } from '../src/lib/measure/compute';
import { dimensionCheck } from '../src/lib/measure/dimension-check';
import type { Library, Measure, PlatformSection } from '../src/lib/measure/schema';

let failures = 0;
const ok = (cond: boolean, msg: string) => { if (cond) { console.log(`  ✓ ${msg}`); return; } failures++; console.log(`  ✗ ${msg}`); };
const throwsWith = (fn: () => unknown, re: RegExp): boolean => {
  try { fn(); return false; } catch (e) { return re.test(e instanceof Error ? e.message : String(e)); }
};

const platform: PlatformSection = {
  country: 'kz',
  rows: [{
    key: 'grid_ef_avg', value: 0.773, unit: 'tCO₂/MWh',
    label: { ru: 'Средний коэффициент выбросов сети', en: 'Average grid emission factor' },
    status_date: '2026-12-12',
    source: {
      repo: 'koregen', ref: 'main', commit: '0'.repeat(40), path: 'site/lib/grid_ef.json',
      json_path: 'countries[cc=kz].koregen_avg', sha256: 'f'.repeat(64),
    },
  }],
};
const units = { ...seedLibrary.units, 'tCO₂/MWh': seedLibrary.units['tCO₂/MWh'] ?? { dim: { mass_co2: 1, energy: -1 }, scale: 1 } };
const library: Library = { ...seedLibrary, units, platform };
const kz3 = getSeedMeasure('kz-3') as Measure;

console.log('resolver');
const resolve = makeResolver(kz3, library);
ok(resolve('kgn:kz#grid_ef_avg') === 0.773, 'kgn:kz#grid_ef_avg → 0.773');
ok(throwsWith(() => resolve('kgn:kz#no_such_key'), /no platform number 'no_such_key' for 'kz' \(known: grid_ef_avg\)/), 'unknown key fails, naming the known keys');
ok(throwsWith(() => resolve('kgn:uz#grid_ef_avg'), /country 'uz' is not the measure's country 'kz'/), 'country mismatch fails');
ok(throwsWith(() => resolve('kgn:grid_ef_avg'), /form 'kgn:<cc>#<key>'/), 'malformed ref (no <cc>#) fails');
ok(throwsWith(() => makeResolver(kz3, seedLibrary)('kgn:kz#grid_ef_avg'), /no platform section/), 'library without a platform section fails');

console.log('resolve_ref');
const d = resolveRefDetail('kgn:kz#grid_ef_avg', library);
ok(d.value === 0.773 && d.unit === 'tCO₂/MWh', 'returns value + unit');
ok(d.source?.repo === 'koregen' && d.source.ref === 'main' && d.source.path === 'site/lib/grid_ef.json'
  && d.source.json_path === 'countries[cc=kz].koregen_avg' && d.source.sha256.length === 64, 'returns the pinned source');
ok(d.label?.en === 'Average grid emission factor' && d.status_date === '2026-12-12', 'returns label + status_date');
ok(throwsWith(() => resolveRefDetail('kgn:kz#nope', library), /^resolve_ref 'kgn:kz#nope'/), 'unknown key fails in resolve_ref too');
ok(throwsWith(() => resolveRefDetail('kgn:tj#grid_ef_avg', library), /country 'tj'/), 'country mismatch fails in resolve_ref too');

console.log('flow through a measure');
// Same value as res:coal#ef → the measure must compute to the same numbers through kgn:.
const sameValue: Library = { ...library, platform: { ...platform, rows: [{ ...platform.rows[0], value: resolve('res:coal#ef') }] } };
const swapped = JSON.parse(JSON.stringify(kz3).replaceAll('"res:coal#ef"', '"kgn:kz#grid_ef_avg"')) as Measure;
ok(JSON.stringify(swapped).includes('kgn:kz#grid_ef_avg'), 'kz-3 seed cites res:coal#ef (swapped to kgn:)');
const a = compute(kz3, sameValue);
const b = compute(swapped, sameValue);
ok(a.abatementKt === b.abatementKt && a.mac === b.mac, `kgn: row with the coal EF value reproduces kz-3 (abatement ${a.abatementKt.toFixed(3)} kt)`);
const c = compute(swapped, library);
ok(Math.abs(c.abatementKt / a.abatementKt - 0.773 / resolve('res:coal#ef')) < 1e-9, 'kgn: value 0.773 scales kz-3 abatement proportionally');
const dim = dimensionCheck(swapped, library);
ok(dim.status === 'ok', `dimension check reads the row unit (status ${dim.status}${dim.issues.length ? `: ${dim.issues.join('; ')}` : ''})`);

console.log('discount rate (W4b)');
// The engine's rate is the platform row `discount_rate`; globals.discountRate only without one.
const drRow = { ...platform.rows[0], key: 'discount_rate', value: 0.12, unit: 'fraction',
  source: { ...platform.rows[0].source, path: 'site/lib/discount_rate.json', json_path: 'countries[cc=kz].discount_rate' } };
const noGlobal = { ...seedLibrary.globals }; delete noGlobal.discountRate;
const withRow: Library = { ...library, globals: noGlobal, platform: { ...platform, rows: [...platform.rows, drRow] } };
ok(discountRateOf(withRow) === 0.12, 'platform row discount_rate → 0.12');
ok(discountRateOf(seedLibrary) === seedLibrary.globals.discountRate, 'no platform row → legacy globals.discountRate (file seed)');
ok(throwsWith(() => discountRateOf({ ...withRow, globals: { ...noGlobal, discountRate: 0.1 } }), /two homes/), 'row and a different global → error');
ok(throwsWith(() => discountRateOf({ ...withRow, globals: noGlobal, platform: undefined }), /no discount rate/), 'neither → error');
const lev = withDiscountRate(withRow, 0.08);
ok(discountRateOf(lev) === 0.08 && makeResolver(kz3, lev)('kgn:kz#discount_rate') === 0.08 && discountRateOf(withRow) === 0.12,
  'withDiscountRate moves the row (engine + kgn: ref), original untouched');
ok(discountRateOf(withDiscountRate(seedLibrary, 0.08)) === 0.08, 'withDiscountRate on the file seed sets the legacy global');
const r12 = compute(kz3, withRow), r08 = compute(kz3, lev);
ok(r12.mac === compute(kz3, { ...seedLibrary, globals: { ...seedLibrary.globals, discountRate: 0.12 } }).mac, 'row 0.12 computes kz-3 like global 0.12');
ok(r12.mac !== r08.mac, `rate moves kz-3 MAC (${r12.mac.toFixed(2)} → ${r08.mac.toFixed(2)} at 8 %)`);

console.log(`\n${failures === 0 ? 'PASS' : `FAIL (${failures})`}`);
process.exit(failures === 0 ? 0 : 1);
