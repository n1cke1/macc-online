// Carbon-price readout over the plotted curve — pure functions, no React, no calc engine.
//
// A MACC answers "at carbon price P, which measures clear and how much abatement do they buy?"
// and the reverse "what does it cost to reach N Mt/yr?". Both are read straight off the merit
// order, so they live here as plain arithmetic over MaccPoint (mac in USD/t CO₂, abatement in
// kt CO₂eq/yr). `scripts/readout-test.ts` pins them against a hand-computed bar set.
//
// Cost convention: the area under the curve. One bar costs mac × abatement per year:
//   USD/t × kt/yr = 1000 USD/yr  →  mUSD/yr = mac × abatementKt / 1000.
// A negative total is a net saving (no-regret bars pay for themselves).
import type { MaccPoint } from '@data/schema';

type Bar = Pick<MaccPoint, 'id' | 'mac' | 'abatementKt'>;

/** Annual net cost of one bar, mUSD/yr (area of the bar). */
export function barCostMUsd(p: Bar): number {
  return (p.mac * p.abatementKt) / 1000;
}

/** The curve as the chart plots it: hidden sectors and (by default) displaced measures dropped,
 *  sorted cheapest-first. The readout and the chart must use the same set. */
export function visiblePoints<T extends MaccPoint>(
  projects: T[],
  hiddenSectors: ReadonlySet<string>,
  showDisplaced: boolean,
): T[] {
  return projects
    .filter((p) => (showDisplaced || !p.displaced) && !hiddenSectors.has(p.sector))
    .sort((a, b) => a.mac - b.mac);
}

export interface ClearingReadout {
  /** Carbon price the readout was computed at, USD/t CO₂. */
  price: number;
  /** Measures whose MAC is at or below the price. */
  count: number;
  /** Measures on the curve in total. */
  total: number;
  /** Abatement of the cleared set, kt CO₂eq/yr. */
  abatementKt: number;
  /** Abatement of the whole curve, kt CO₂eq/yr. */
  totalAbatementKt: number;
  /** Net annual cost of the cleared set (area under the curve), mUSD/yr. */
  costMUsd: number;
  ids: number[];
}

/** Which measures clear at a carbon price: every bar with MAC ≤ price. */
export function clearingAt(points: Bar[], price: number): ClearingReadout {
  const cleared = points.filter((p) => p.mac <= price);
  return {
    price,
    count: cleared.length,
    total: points.length,
    abatementKt: cleared.reduce((s, p) => s + p.abatementKt, 0),
    totalAbatementKt: points.reduce((s, p) => s + p.abatementKt, 0),
    costMUsd: cleared.reduce((s, p) => s + barCostMUsd(p), 0),
    ids: cleared.map((p) => p.id),
  };
}

export interface TargetReadout {
  /** Requested abatement, kt CO₂eq/yr. */
  targetKt: number;
  /** False when the whole curve abates less than the target. */
  reachable: boolean;
  /** Measures used cheapest-first, the last one possibly in part. */
  count: number;
  /** MAC of the last measure used — the carbon price needed to reach the target, USD/t. */
  marginalMac: number;
  /** Net annual cost of reaching the target (area under the curve up to it), mUSD/yr. */
  costMUsd: number;
  /** Abatement of the whole curve, kt CO₂eq/yr. */
  totalAbatementKt: number;
}

/** Cost of reaching `targetKt` by taking measures cheapest-first; the last bar is taken
 *  pro rata (only the slice needed to hit the target). */
export function costToReach(points: Bar[], targetKt: number): TargetReadout {
  const sorted = [...points].sort((a, b) => a.mac - b.mac);
  const totalAbatementKt = sorted.reduce((s, p) => s + p.abatementKt, 0);
  let cum = 0;
  let cost = 0;
  let count = 0;
  let marginalMac = 0;
  for (const p of sorted) {
    if (cum >= targetKt) break;
    const take = Math.min(p.abatementKt, targetKt - cum);
    cost += (p.mac * take) / 1000;
    cum += take;
    count += 1;
    marginalMac = p.mac;
  }
  return {
    targetKt,
    reachable: totalAbatementKt >= targetKt,
    count,
    marginalMac,
    costMUsd: cost,
    totalAbatementKt,
  };
}
