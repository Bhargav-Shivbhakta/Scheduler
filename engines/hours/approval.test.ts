import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { lowerAllocationForApproval, type ApprovalInput } from './approval';
import { addWork } from './work';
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

const request = (over: Partial<ApprovalInput> = {}): ApprovalInput => ({
  slotPath: slotOf(9),
  startsAt: START,
  minutes: 120,
  requestExpiresAt: START - DAY,
  unitIds: ['u1', 'u2'],
  ...over,
});
const approve = (w: World, input = request(), ctx = admin, unit = UNIT_PATH) =>
  w.run((tx, deps) => lowerAllocationForApproval(tx, ctx, PERSON, unit, input, deps));
const withWork = async (minutes: number) => {
  const w = makeWorld();
  await w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', START, minutes));
  return w;
};

it('lowers the unit allocation so allocated plus work fits, and adds the slot in the same write', async () => {
  const w = await withWork(400); // allocated 600 + 300 by default = 900; work becomes 520
  const res = await approve(w);
  expect(res).toEqual({
    ok: true,
    weekKey: WEEK,
    changed: true,
    allocatedMinutes: 380,
    reducedByMinutes: 220,
  });
  expect(w.store.at(ledgerAt())).toEqual({
    allocatedByUnit: { u1: 380 },
    workMinutes: 520,
    entries: [
      { slotPath: slotOf(1), unitId: 'u1', minutes: 400 },
      { slotPath: slotOf(9), unitId: 'u1', minutes: 120 },
    ],
    version: 2,
  });
  const audit = w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p));
  expect(audit).toEqual([
    expect.objectContaining({
      actorId: 'pa1',
      action: 'ledger.allocationLowered',
      before: { allocatedMinutes: 600 },
      after: { unitId: 'u1', weekKey: WEEK, allocatedMinutes: 380 },
      reason: 'over_limit_approval',
    }),
  ]);
  expect(w.store.paths('orgs/orgA/domainEvents/')).toHaveLength(1);
});

it('never raises an allocation: with room to spare it only adds the slot', async () => {
  const w = await withWork(60); // 900 allocated + 180 work is under 1200
  const res = await approve(w);
  expect(res).toMatchObject({
    ok: true,
    changed: true,
    allocatedMinutes: 600,
    reducedByMinutes: 0,
  });
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: {}, workMinutes: 180 });
  expect(w.store.paths('orgs/orgA/audit/')).toEqual([]);
});

it('counts a stored allocation in another unit and lowers only this unit', async () => {
  const w = await withWork(400);
  await w.run((_t, deps) =>
    setAllocation(otherUnitAdmin, PERSON, 'orgs/orgA/units/u2', WEEK, 500, 'correction', deps),
  );
  const res = await approve(w); // 600 + 500 = 1100, work 520 => reduce 420
  expect(res).toMatchObject({ ok: true, allocatedMinutes: 180, reducedByMinutes: 420 });
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 180, u2: 500 } });
});

it('refuses when this unit allocation cannot cover the reduction and writes nothing', async () => {
  const w = await withWork(400);
  w.store.seed('orgs/orgA/units/u1/memberships/pw1', {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: 100,
  });
  w.store.seed('orgs/orgA/units/u2/memberships/pw1', {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: 800,
  });
  const before = w.store.at(ledgerAt());
  expect(await approve(w)).toEqual({ ok: false, reason: 'ALLOCATION_TOO_LOW' });
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('refuses at or after the request expiry and when work alone passes the hard limit', async () => {
  const w = await withWork(400);
  expect(await approve(w, request({ requestExpiresAt: NOW }))).toEqual({
    ok: false,
    reason: 'REQUEST_EXPIRED',
  });
  expect(await approve(w, request({ requestExpiresAt: NOW + 1 }))).toMatchObject({ ok: true });
  const full = await withWork(1100);
  expect(await approve(full)).toEqual({ ok: false, reason: 'HOUR_CAP_HARD' });
  expect(full.store.at(ledgerAt())).toMatchObject({ workMinutes: 1100, version: 1 });
});

it('is a no-op on a retry: the slot already in the ledger is not counted twice', async () => {
  const w = await withWork(400);
  await approve(w);
  const before = w.store.at(ledgerAt());
  const again = await approve(w);
  expect(again).toEqual({
    ok: true,
    weekKey: WEEK,
    changed: false,
    allocatedMinutes: 380,
    reducedByMinutes: 0,
  });
  expect(w.store.at(ledgerAt())).toEqual(before);
});

it('only the unit admin of that unit, in the same organization, with a worker member', async () => {
  const w = await withWork(400);
  expect(await codeOf(approve(w, request(), worker))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(approve(w, request(), otherUnitAdmin))).toBe('NOT_AUTHORIZED');
  const other = w.run((tx, deps) =>
    lowerAllocationForApproval(tx, admin, 'orgs/orgB/people/pw1', UNIT_PATH, request(), deps),
  );
  expect(await codeOf(other)).toBe('NOT_AUTHORIZED');
  const ghost = w.run((tx, deps) =>
    lowerAllocationForApproval(tx, admin, 'orgs/orgA/people/nobody', UNIT_PATH, request(), deps),
  );
  expect(await codeOf(ghost)).toBe('NOT_A_MEMBER');
});

it('fails closed on every bad input', async () => {
  const w = await withWork(400);
  const bad: Partial<ApprovalInput>[] = [
    { slotPath: 'x' },
    { slotPath: slotOf(9, 'u2') },
    { startsAt: Number.NaN },
    { minutes: 0 },
    { requestExpiresAt: Infinity },
    { unitIds: ['u2'] },
    { unitIds: 'u1' as never },
    { unitIds: ['u1', 'a/b'] },
  ];
  for (const over of bad) expect(await codeOf(approve(w, request(over)))).toBe('INVALID_INPUT');
  expect(await codeOf(approve(w, null as never))).toBe('INVALID_INPUT');
  expect(await codeOf(approve(w, request(), null as never))).toBe('INVALID_INPUT');
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 400, version: 1 });
});

it('fails closed on a broken clock', async () => {
  const w = await withWork(400);
  const call = w.run((tx, deps) =>
    lowerAllocationForApproval(tx, admin, PERSON, UNIT_PATH, request(), {
      ...deps,
      now: () => new Date(Number.NaN),
    }),
  );
  expect(await codeOf(call)).toBe('INVALID_INPUT');
});
