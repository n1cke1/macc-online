// Carbon-price readout — pinned against a hand-computed bar set.
// `npm run readout-test`. Plain TS, no framework; exits non-zero on failure.
//
// Fixture (already in merit order; mac USD/t, abatement kt/yr, cost = mac×kt/1000 mUSD/yr):
//   A  mac −20  1000 kt  → −20.0
//   B  mac  10  2000 kt  →  20.0
//   C  mac  40   500 kt  →  20.0
//   D  mac 100  1500 kt  → 150.0
//
// At $40/t: A+B+C clear (C exactly at the line) → 3 measures, 3500 kt, cost −20+20+20 = 20.
// At $0/t: only A → 1 measure, 1000 kt, cost −20.
// Reach 3000 kt: A (1000) + B (2000) → 2 measures, marginal 10, cost 0.
// Reach 4000 kt: A + B + C + 500 kt of D → 4 measures, marginal 100, cost 20 + 100×500/1000 = 70.
// Reach 9000 kt: total is 5000 → unreachable; cost of the whole curve = 170.
import { clearingAt, costToReach, visiblePoints } from '../src/lib/curve-readout';
import { projects, totals } from '../src/lib/data';
import type { MaccPoint } from '../data/schema';

let failures = 0;
function eq(label: string, actual: number | boolean, expected: number | boolean) {
  const ok = typeof expected === 'number'
    ? Math.abs((actual as number) - expected) < 1e-9
    : actual === expected;
  console.log(`  ${ok ? '✓' : '✗'} ${label}: ${actual}${ok ? '' : ` (expected ${expected})`}`);
  if (!ok) failures++;
}

const bar = (id: number, mac: number, abatementKt: number, sector = '1.A.1') =>
  ({ id, mac, abatementKt, sector }) as unknown as MaccPoint;
const fixture = [bar(1, -20, 1000), bar(2, 10, 2000), bar(3, 40, 500, '2'), bar(4, 100, 1500)];

console.log('clearingAt');
const at40 = clearingAt(fixture, 40);
eq('$40 count', at40.count, 3);
eq('$40 abatement kt', at40.abatementKt, 3500);
eq('$40 cost mUSD/yr', at40.costMUsd, 20);
const at0 = clearingAt(fixture, 0);
eq('$0 count', at0.count, 1);
eq('$0 abatement kt', at0.abatementKt, 1000);
eq('$0 cost mUSD/yr', at0.costMUsd, -20);

console.log('costToReach');
const r3000 = costToReach(fixture, 3000);
eq('3000 kt count', r3000.count, 2);
eq('3000 kt marginal', r3000.marginalMac, 10);
eq('3000 kt cost', r3000.costMUsd, 0);
const r4000 = costToReach(fixture, 4000);
eq('4000 kt count', r4000.count, 4);
eq('4000 kt marginal', r4000.marginalMac, 100);
eq('4000 kt cost', r4000.costMUsd, 70);
const r9000 = costToReach(fixture, 9000);
eq('9000 kt reachable', r9000.reachable, false);
eq('9000 kt cost (whole curve)', r9000.costMUsd, 170);

console.log('visiblePoints');
const hidden = visiblePoints(fixture, new Set(['2']), false);
eq('hiding sector 2 drops C', hidden.length, 3);
eq('$40 without C clears 2', clearingAt(hidden, 40).count, 2);

console.log('baked curve consistency');
const all = clearingAt(projects, Number.POSITIVE_INFINITY);
eq('infinite price clears every bar', all.count, projects.length);
eq('…and its abatement equals totals.abatementKt', Math.round(all.abatementKt), Math.round(totals.abatementKt));
eq('no-regret slice equals totals.noRegretsAbatementKt',
  Math.round(clearingAt(projects.filter((p) => p.mac < 0), 0).abatementKt),
  Math.round(totals.noRegretsAbatementKt));

console.log(failures ? `\nFAIL (${failures})` : '\nPASS');
process.exit(failures ? 1 : 0);
