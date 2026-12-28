import { expect, it } from 'vitest';
import { lowerAllocationForApproval, type ApprovalInput } from './approval';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  admin,
  codeOf,
  ledgerAt,
  makeWorld,
  slotOf,
  type World,
} from './testing.fakes';

const request = (over: Partial<ApprovalInput> = {}): ApprovalInput => ({
  slotPath: slotOf(9),
  startsAt: START,
  minutes: 120,
  requestExpiresAt: START - DAY,
  ...over,
});
const approve = (w: World, input = request(), ctx = admin, unit = UNIT_PATH) =>
  w.run((tx, deps) => lowerAllocationForApproval(tx, ctx, PERSON, unit, input, deps));
/** A week with `minutes` of work in u1 and `other` minutes allocated (stored) in u2. */
const withWork = (minutes: number, other = 300) => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u2: other },
    workMinutes: minutes,
    entries: [{ slotPath: slotOf(1), unitId: 'u1', minutes }],
    version: 1,
  });
  return w;
};

it('[R-HRS-042] an approval retried with other minutes is a LEDGER_CONFLICT and writes nothing', async () => {
  const w = withWork(400);
  await approve(w);
  const before = w.store.at(ledgerAt());
  expect(await codeOf(approve(w, request({ minutes: 60 })))).toBe('LEDGER_CONFLICT');
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('[R-HRS-050] refuses with ALLOCATION_TOO_LOW when all the grading is allocated in another unit', async () => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 0, u2: 1200 }, // nothing of this unit's allocation can be lowered
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  const before = w.store.at(ledgerAt());
  expect(await approve(w, request({ minutes: 60 }))).toEqual({
    ok: false,
    reason: 'ALLOCATION_TOO_LOW',
  });
  expect(w.store.at(ledgerAt())).toEqual(before); // the other unit's allocation is never touched
  expect(w.store.paths('orgs/orgA/audit/')).toEqual([]);
});

it('a retry of an approval that needed no reduction reports a reduction of 0', async () => {
  const w = withWork(100); // 600 + 300 + 100 + 120 = 1120, within the limit
  expect(await approve(w)).toMatchObject({ ok: true, changed: true, reducedByMinutes: 0 });
  expect(await approve(w)).toMatchObject({ ok: true, changed: false, reducedByMinutes: 0 });
});
