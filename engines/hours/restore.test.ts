import { expect, it } from 'vitest';
import { lowerAllocationForApproval } from './approval';
import { moveWork, removeWork, restoreApprovalAllocation } from './work';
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

/** Week with 400 minutes of work, 600 + 300 allocated; approving slot 9 lowers u1 to 380. */
async function approved(): Promise<World> {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 600, u2: 300 },
    workMinutes: 400,
    entries: [{ slotPath: slotOf(1), unitId: 'u1', minutes: 400 }],
    version: 1,
  });
  const input = {
    slotPath: slotOf(9),
    startsAt: START,
    minutes: 120,
    requestExpiresAt: START - DAY,
  };
  await w.run((tx, deps) => lowerAllocationForApproval(tx, admin, PERSON, UNIT_PATH, input, deps));
  return w;
}

const audits = (w: World, action: string) =>
  w.store
    .paths('orgs/orgA/audit/')
    .map((p) => w.store.at(p) as Record<string, unknown>)
    .filter((e) => e['action'] === action);

it('[R-HRS-049] an approval records the slot, its reduction, the prior allocation and the time', async () => {
  const w = await approved();
  expect(w.store.at(ledgerAt())).toMatchObject({
    allocatedByUnit: { u1: 380, u2: 300 },
    entries: [
      { slotPath: slotOf(1) },
      {
        slotPath: slotOf(9),
        minutes: 120,
        approval: { reducedByMinutes: 220, priorMinutes: 600, approvedAt: w.clock },
      },
    ],
  });
  expect(audits(w, 'ledger.allocationLowered')[0]).toMatchObject({
    before: { allocatedMinutes: 600 },
    after: { allocatedMinutes: 380, slotPath: slotOf(9) },
  });
});

it('[R-HRS-049] releasing the approved slot adds back the reduction, never past the soft limit', async () => {
  const w = await approved();
  const res = await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(9), START, deps));
  expect(res.changed).toBe(true);
  // 600 prior, but 300 (u2) + 400 (work that remains) leave room for 500: total 1200, not 1300
  expect(w.store.at(ledgerAt())).toMatchObject({
    allocatedByUnit: { u1: 500, u2: 300 },
    workMinutes: 400,
    version: 3,
  });
  expect(audits(w, 'ledger.allocationRestored')[0]).toMatchObject({
    before: { allocatedMinutes: 380 },
    after: { allocatedMinutes: 500, slotPath: slotOf(9) },
    reason: 'approval_released',
  });
});

it('[R-HRS-049] the whole prior allocation comes back when the remaining work leaves room', async () => {
  const w = await approved();
  await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(1), START, deps));
  await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(9), START, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 600, u2: 300 } });
});

it('[R-HRS-049] restoreApprovalAllocation restores it too, and a repeat changes nothing', async () => {
  const w = await approved();
  await w.run((tx, deps) => restoreApprovalAllocation(tx, PERSON, slotOf(9), START, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 500 } });
  const again = await w.run((tx, deps) =>
    restoreApprovalAllocation(tx, PERSON, slotOf(9), START, deps),
  );
  expect(again.changed).toBe(false);
});

it('[R-HRS-049] moving the approved slot out of the week restores it; a move within the week does not', async () => {
  const w = await approved();
  await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(9), START, START + DAY, 150, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 380 } });
  const res = await w.run((tx, deps) =>
    moveWork(tx, PERSON, slotOf(9), START, START + 7 * DAY, 150, deps),
  );
  expect(res).toMatchObject({ fromWeekKey: WEEK, toWeekKey: '2027-W11' });
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 500 }, workMinutes: 400 });
  const moved = w.store.at(ledgerAt('pw1', '2027-W11')) as { entries: object[] };
  expect(moved.entries).toEqual([{ slotPath: slotOf(9), unitId: 'u1', minutes: 150 }]);
});

it('[R-HRS-049] a restore never lowers an allocation and never passes a lowered soft limit', async () => {
  const w = await approved();
  w.store.seed('orgs/orgA/policy/current', { softWeeklyMinutes: 500, hardWorkWeeklyMinutes: 500 });
  await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(9), START, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 380, u2: 300 } });
  expect(audits(w, 'ledger.allocationRestored')).toEqual([]);
});

it('releasing a slot that was not an approval leaves every allocation alone', async () => {
  const w = await approved();
  await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(1), START, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 380, u2: 300 } });
  expect(audits(w, 'ledger.allocationRestored')).toEqual([]);
});
