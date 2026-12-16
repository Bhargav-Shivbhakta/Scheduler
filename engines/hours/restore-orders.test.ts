import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { lowerAllocationForApproval } from './approval';
import { removeWork } from './work';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  ledgerAt,
  makeWorld,
  otherUnitAdmin,
  slotOf,
  type World,
} from './testing.fakes';

const SOFT = 1200;
const SLOTS = [9, 8, 7];
const MINUTES: Record<number, number> = { 9: 120, 8: 60, 7: 30 };

const approve = (w: World, n: number) =>
  w.run((tx, deps) =>
    lowerAllocationForApproval(
      tx,
      admin,
      PERSON,
      UNIT_PATH,
      {
        slotPath: slotOf(n),
        startsAt: START,
        minutes: MINUTES[n] as number,
        requestExpiresAt: START - DAY,
      },
      deps,
    ),
  );

type Doc = { allocatedByUnit: Record<string, number>; workMinutes: number };
const doc = (w: World) => w.store.at<Doc>(ledgerAt()) as Doc;
const total = (w: World) =>
  Object.values(doc(w).allocatedByUnit).reduce((a, b) => a + b, 0) + doc(w).workMinutes;

/** u1 900 and u2 300; three approvals stack on u1; then a correction raises u2 to 400 (1300). */
async function stackedThenCorrected(): Promise<World> {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 900, u2: 300 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  for (const n of SLOTS) {
    await approve(w, n);
    w.clock += 1000;
  }
  await w.run((_t, deps) =>
    setAllocation(otherUnitAdmin, PERSON, 'orgs/orgA/units/u2', WEEK, 400, 'correction', deps),
  );
  return w;
}

const orders = (xs: number[]): number[][] =>
  xs.length <= 1
    ? [xs]
    : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((o) => [x, ...o]));

it('[R-HRS-049] three stacked approvals end at the same allocation in all six release orders', async () => {
  expect(orders(SLOTS)).toHaveLength(6);
  const finals = new Set<number>();
  for (const order of orders(SLOTS)) {
    const w = await stackedThenCorrected();
    expect(total(w)).toBe(1300); // the verifier's case: a correction put the week over the limit
    for (const n of order) {
      const before = total(w);
      await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(n), START, deps));
      expect(total(w)).toBeLessThanOrEqual(Math.max(SOFT, before)); // a restore never adds to an excess
    }
    expect(total(w)).toBeLessThanOrEqual(SOFT);
    finals.add(doc(w).allocatedByUnit['u1'] as number);
    expect(doc(w).allocatedByUnit['u1']).toBe(800); // 900 prior, but u2's 400 leaves room for 800
    expect(total(w)).toBe(SOFT); // no minute that fits under the limit is lost
  }
  expect(finals.size).toBe(1);
});
