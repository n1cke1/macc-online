// W3d — library hygiene checks (`src/lib/measure/hygiene.ts`). `npm run hygiene-test`; exits non-zero on failure.
// Asserts: a unit outside seed + overlay is reported wherever it sits (not only in a formula), an empty
// unit too, an overlay unit fixes it; a `length` unit is a valid overlay entry and a made-up base is not;
// an English `ru` is flagged, Russian text and abbreviations / formulas pass.
import { isRussianText, nonRussianNames, overlayUnitIssues, unitVocabulary, unknownUnits } from '../src/lib/measure/hygiene';

let failures = 0;
const ok = (cond: boolean, msg: string) => { if (cond) { console.log(`  ✓ ${msg}`); return; } failures++; console.log(`  ✗ ${msg}`); };

console.log('units');
const vocab = unitVocabulary({ 'км': { dim: { length: 1 }, scale: 1 } });
const doc = {
  inputs: { a: { unit: 'МВт' }, b: { unit: 'км' }, c: { unit: 'попугаев' }, d: { unit: '' } },
  technologies: [{ capex_ud_unit: '$/kW' }, { capex_ud_unit: '$/попугай' }],
  product: { service_unit: 'MWh', service_unit_ref: 'not-a-unit' },
};
const bad = unknownUnits(doc, vocab, 'm');
ok(bad.length === 3, `three unknown units reported (got ${bad.length}: ${bad.join(' | ')})`);
ok(bad.some((e) => e.startsWith("m.inputs.c.unit: unknown unit 'попугаев'")), 'an input unit outside any formula is reported with its path');
ok(bad.some((e) => e.includes("m.inputs.d.unit: unknown unit ''")), 'an empty unit is unknown');
ok(bad.some((e) => e.includes('m.technologies[1].capex_ud_unit')), 'capex_ud_unit is checked');
ok(!bad.some((e) => e.includes('service_unit_ref')), 'service_unit_ref (a product ref) is not a unit');
ok(unknownUnits(doc, unitVocabulary(undefined), 'm').some((e) => e.includes("'км'")), 'without the overlay км is unknown');
ok(overlayUnitIssues({ 'км': { dim: { length: 1 }, scale: 1 } }).length === 0, 'length is a base dimension');
ok(overlayUnitIssues({ 'x': { dim: { parsec: 1 } as never, scale: 1 } }).some((e) => e.includes("unknown base dimension 'parsec'")), 'a made-up base dimension is rejected');
ok(overlayUnitIssues({ 'y': { dim: {}, scale: 0 } }).length === 1, 'a zero scale is rejected');

console.log('Russian names');
for (const s of ['Уголь', 'Тепловые насосы', 'CCS', 'CO₂', 'LNG', 'O&M', '3-NOP', 'ТЭЦ (CHP)', 'Эксплуатация (O&M)']) {
  ok(isRussianText(s), `'${s}' passes`);
}
for (const s of ['Heat pumps', 'O&M and monitoring', 'capex_ud_solar', 'eff']) ok(!isRussianText(s), `'${s}' is flagged`);
const names = nonRussianNames({
  a: { name: { ru: 'Heat pumps', en: 'Heat pumps' } },
  b: { indicators: [{ label: { ru: 'capex_ud_km', en: 'capex_ud_km' } }] },
  c: { name: { ru: 'Тепловые насосы', en: 'Heat pumps' } },
  d: { name: { ru: 'CCS', en: 'CCS' } },
}, 'lib');
ok(names.length === 2, `two non-Russian names (got ${names.length}: ${names.join(' | ')})`);
ok(names.some((e) => e === "lib.a.name.ru is not Russian: 'Heat pumps' (same as en)"), 'message names the path and marks ru == en');
ok(names.some((e) => e.startsWith('lib.b.indicators[0].label.ru')), 'indicator labels are checked');

console.log(failures ? `\n${failures} failure(s)` : '\nall passed');
process.exit(failures === 0 ? 0 : 1);
