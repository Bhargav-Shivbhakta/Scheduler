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
  slotOf,
  type World,
} from './testing.fakes';

const SOFT = 1200;

const approve = (w: World, n: number, minutes: number) =>
  w.run((tx, deps) =>
    lowerAllocationForApproval(
      tx,
      admin,
      PERSON,
      UNIT_PATH,
      { slotPath: slotOf(n), startsAt: START, minutes, requestExpiresAt: START - DAY },
      deps,
    ),
  );

/** 900 + 300 allocated, no work; approving slot 9 (120) then slot 8 (60) lowers u1 twice. */
async function stacked(): Promise<World> {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 900, u2: 300 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  await approve(w, 9, 120);
  w.clock += 1000;
  await approve(w, 8, 60);
  return w;
}

const ledger = (w: World) =>
  w.store.at<{ allocatedByUnit: Record<string, number>; workMinutes: number }>(ledgerAt()) as {
    allocatedByUnit: Record<string, number>;
    workMinutes: number;
  };
const total = (w: World) =>
  Object.values(ledger(w).allocatedByUnit).reduce((a, b) => a + b, 0) + ledger(w).workMinutes;
const release = (w: World, n: number) =>
  w.run((tx, deps) => removeWork(tx, PERSON, slotOf(n), START, deps));
const events = (w: World, type: string) =>
  w.store
    .paths('orgs/orgA/domainEvents/')
    .map((p) => w.store.at(p) as { type: string; payload: Record<string, unknown> })
    .filter((e) => e.type === type);

it('[R-HRS-049] two stacked approvals released oldest first stay within the limit and lose nothing', async () => {
  const w = await stacked();
  expect(ledger(w).allocatedByUnit['u1']).toBe(720);
  await release(w, 9);
  expect(total(w)).toBeLessThanOrEqual(SOFT);
  expect(ledger(w).allocatedByUnit['u1']).toBe(840);
  await release(w, 8);
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 900, u2: 300 }, workMinutes: 0 });
});

it('[R-HRS-049] two stacked approvals released newest first stay within the limit and lose nothing', async () => {
  const w = await stacked();
  await release(w, 8);
  expect(total(w)).toBeLessThanOrEqual(SOFT);
  expect(ledger(w).allocatedByUnit['u1']).toBe(780);
  await release(w, 9);
  expect(ledger(w)).toMatchObject({ allocatedByUnit: { u1: 900, u2: 300 }, workMinutes: 0 });
});

it('[R-HRS-049] after an admin change the release restores nothing and emits ledger.restoreSkipped', async () => {
  const w = await stacked();
  w.clock += 1000;
  await w.run((_t, deps) =>
    setAllocation(admin, PERSON, UNIT_PATH, WEEK, 500, 'workload_change', deps),
  );
  await release(w, 9);
  expect(ledger(w).allocatedByUnit['u1']).toBe(500);
  expect(events(w, 'ledger.restoreSkipped')).toHaveLength(1);
  const e = events(w, 'ledger.restoreSkipped')[0];
  expect(e?.payload).toMatchObject({ unitId: 'u1', weekKey: WEEK, slotPath: slotOf(9) });
  expect(
    events(w, 'ledger.allocationChanged').some((x) =>
      JSON.stringify(x).includes('approval_released'),
    ),
  ).toBe(false);
});

it('[R-HRS-049] an admin change made before the approval does not stop the restore', async () => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 900, u2: 300 },
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  await w.run((_t, deps) =>
    setAllocation(admin, PERSON, UNIT_PATH, WEEK, 900, 'planned_grading', deps),
  );
  w.clock += 1000;
  await approve(w, 9, 120);
  await release(w, 9);
  expect(ledger(w).allocatedByUnit['u1']).toBe(900);
  expect(events(w, 'ledger.restoreSkipped')).toEqual([]);
});
