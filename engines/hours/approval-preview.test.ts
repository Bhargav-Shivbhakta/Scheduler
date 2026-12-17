import { expect, it } from 'vitest';
import { previewApproval } from './approval-preview';
import type { ApprovalInput } from './approval';
import {
  DAY,
  NOW,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  ledgerAt,
  makeWorld,
  otherUnitAdmin,
  slotOf,
  worker,
  type World,
} from './testing.fakes';

const input = (over: Partial<ApprovalInput> = {}): ApprovalInput => ({
  slotPath: slotOf(9),
  startsAt: START,
  minutes: 120,
  requestExpiresAt: START - DAY,
  ...over,
});
const preview = (w: World, i = input(), ctx = worker, unit = UNIT_PATH) =>
  w.run((tx, deps) => previewApproval(tx, ctx, PERSON, unit, i, deps));
/** A week with `minutes` of work in u1 and `other` minutes stored for u2 (u1 keeps its 600). */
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

// previewApproval (read only)
it('[R-HRS-050] says what an approval would leave, without writing anything', async () => {
  const w = withWork(400);
  const writes = JSON.stringify([...w.store.docs]);
  const res = await preview(w);
  expect(res).toEqual({
    ok: true,
    weekKey: WEEK,
    allocatedMinutes: 600,
    allocatedTotalMinutes: 900,
    workMinutes: 400,
    softLimitMinutes: 1200,
    newAllocatedMinutes: 380,
  });
  expect(JSON.stringify([...w.store.docs])).toBe(writes);
  expect(w.store.paths('orgs/orgA/audit/')).toEqual([]);
});

it('[R-HRS-050] leaves the allocation alone when there is room', async () => {
  const res = await preview(withWork(60));
  expect(res).toMatchObject({ ok: true, newAllocatedMinutes: 600 });
});

it('[R-HRS-050] refuses with ALLOCATION_TOO_LOW when this unit’s allocation cannot cover the cut', async () => {
  const w = withWork(10, 1100); // 1700 allocated: the cut is far more than u1's 600
  expect(await preview(w)).toEqual({ ok: false, reason: 'ALLOCATION_TOO_LOW' });
});

it('refuses with HOUR_CAP_HARD when work alone passes the hard limit, and REQUEST_EXPIRED past the expiry', async () => {
  expect(await preview(withWork(1100))).toEqual({ ok: false, reason: 'HOUR_CAP_HARD' });
  const late = input({ requestExpiresAt: NOW });
  expect(await preview(withWork(100), late)).toEqual({ ok: false, reason: 'REQUEST_EXPIRED' });
});

it('a slot already in the ledger (an admin move) is previewed as if it were not there', async () => {
  const w = withWork(400);
  const res = await preview(w, input({ slotPath: slotOf(1), minutes: 400 }));
  expect(res).toMatchObject({ ok: true, workMinutes: 0, newAllocatedMinutes: 500 });
});

it('is open to the worker for their own week and to a unit admin, and to nobody else', async () => {
  const w = withWork(60);
  expect((await preview(w, input(), admin)).ok).toBe(true);
  expect(await codeOf(preview(w, input(), otherUnitAdmin))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(preview(w, input(), { ...worker, pid: 'pw2' }))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(preview(w, null as never))).toBe('INVALID_INPUT');
});
