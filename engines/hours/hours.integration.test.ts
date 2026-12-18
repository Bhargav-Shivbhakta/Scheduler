import { expect, it } from 'vitest';
import type { Ctx } from '../identity';
import { weekKeyFor } from '../rules';
import type { HoursTx, WorkDeps } from './ports';
import { allocationFor, setAllocation } from './allocation';
import { lowerAllocationForApproval } from './approval';
import { readOwnWeek, readUnitHours } from './reads';
import { ledgerView } from './view';
import { excludeWork } from './exclusion';
import { addWork, moveWork, removeWork } from './work';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  otherUnitAdmin,
  ledgerAt,
  makeWorld,
  slotOf,
  worker,
} from './testing.fakes';

const U2 = 'orgs/orgA/units/u2';

it('[R-HRS-011] allocation set by the admin or defaulted from the membership drives the ledger view', async () => {
  const w = makeWorld();
  expect(await w.run((tx) => ledgerView(tx, PERSON, WEEK))).toEqual({
    allocatedMinutes: 900,
    workMinutes: 0,
  });
  await w.run((_t, deps) =>
    setAllocation(admin, PERSON, UNIT_PATH, WEEK, 120, 'workload_change', deps),
  );
  await w.run((_t, deps) =>
    setAllocation(otherUnitAdmin, PERSON, U2, WEEK, 300, 'correction', deps),
  );
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 180, deps));
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK))).toBe(120);
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', '2027-W11'))).toBe(600);
  expect(await w.run((tx) => ledgerView(tx, PERSON, WEEK))).toEqual({
    allocatedMinutes: 420, // 120 set in u1 + 300 set in u2
    workMinutes: 180,
  });
  const week = await w.run((_t, deps) => readOwnWeek(worker, WEEK, deps));
  expect(week).toMatchObject({ allocatedByUnit: { u1: 120, u2: 300 }, workMinutes: 180 });
});

it('[R-HRS-041] claims, allocations, moves and reads all use the organization week', async () => {
  const w = makeWorld();
  w.store.seed('orgs/orgA/policy/current', {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 3,
  });
  const tz = 'America/Los_Angeles';
  const tuesday = Date.UTC(2027, 2, 9, 17, 0);
  const tuesdayKey = weekKeyFor(tuesday, tz, 3);
  const wednesdayKey = weekKeyFor(START, tz, 3);
  expect(tuesdayKey).not.toBe(wednesdayKey);
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', tuesday, 60, deps));
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(2), 'u1', START, 90, deps));
  expect(w.store.at(ledgerAt('pw1', tuesdayKey))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(ledgerAt('pw1', wednesdayKey))).toMatchObject({ workMinutes: 90 });
  const moved = await w.run((tx, deps) =>
    moveWork(tx, PERSON, slotOf(1), tuesday, START + DAY, 60, deps),
  );
  expect(moved).toMatchObject({ fromWeekKey: tuesdayKey, toWeekKey: wednesdayKey });
  expect(await w.run((tx) => ledgerView(tx, PERSON, wednesdayKey))).toMatchObject({
    workMinutes: 150,
  });
  expect(w.store.at(ledgerAt('pw1', tuesdayKey))).toMatchObject({ workMinutes: 0, entries: [] });
});

it('[R-HRS-036] the whole claim, drop, change and approval flow treats two people the same', async () => {
  const w = makeWorld();
  const flows = [];
  for (const pid of ['pw1', 'pw4']) {
    w.store.seedMember(`${UNIT_PATH}/memberships/${pid}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 600,
    });
    w.store.seedMember(`orgs/orgA/units/u2/memberships/${pid}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 300,
    });
    const person = `orgs/orgA/people/${pid}`;
    await w.run((tx, deps) => addWork(tx, person, slotOf(1), 'u1', START, 400, deps));
    await w.run((tx, deps) => removeWork(tx, person, slotOf(1), START, deps));
    await w.run((tx, deps) => addWork(tx, person, slotOf(1), 'u1', START, 400, deps));
    const input = {
      slotPath: slotOf(9),
      startsAt: START,
      minutes: 120,
      requestExpiresAt: START - DAY,
    };
    const res = await w.run((tx, deps) =>
      lowerAllocationForApproval(tx, admin, person, UNIT_PATH, input, deps),
    );
    flows.push({ res, ledger: w.store.at(ledgerAt(pid)) });
  }
  expect(flows[0]).toEqual(flows[1]);
  expect(flows[0]?.res).toMatchObject({ ok: true, reducedByMinutes: 220 });
});

it('[R-HRS-044] a unit admin sees the approved person, with the audit trail of every read and change', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 400, deps));
  const input = {
    slotPath: slotOf(9),
    startsAt: START,
    minutes: 120,
    requestExpiresAt: START - DAY,
  };
  await w.run((tx, deps) => lowerAllocationForApproval(tx, admin, PERSON, UNIT_PATH, input, deps));
  const unit = await w.run((_t, deps) => readUnitHours(admin, UNIT_PATH, WEEK, deps));
  expect(unit.rows).toEqual([
    {
      personId: 'pw1',
      allocatedMinutes: 380,
      allocationSource: 'set',
      workMinutes: 520,
      overSoftLimitAcrossUnits: false, // 380 + 300 (u2 default) + 520 = 1200, not over
    },
  ]);
  const actions = w.store
    .paths('orgs/orgA/audit/')
    .map((p) => (w.store.at(p) as { action: string }).action)
    .sort();
  expect(actions).toEqual(['ledger.allocationLowered', 'ledger.weekOpened', 'read']);
});

it('[R-HRS-042] add, repeat, conflict, remove and move keep one consistent ledger', async () => {
  const w = makeWorld();
  const call = (fn: (tx: HoursTx, deps: WorkDeps) => Promise<unknown>) =>
    w.run((tx, deps) => fn(tx, deps));
  await call((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 120, deps));
  await call((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 120, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 120, version: 1 });
  const clash = call((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 30, deps));
  expect(await codeOf(clash)).toBe('LEDGER_CONFLICT');
  await call((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, START + 7 * DAY, 150, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ workMinutes: 0, entries: [] });
  expect(w.store.at(ledgerAt('pw1', '2027-W11'))).toMatchObject({ workMinutes: 150 });
  await call((tx, deps) => removeWork(tx, PERSON, slotOf(1), START + 7 * DAY, deps));
  await call((tx, deps) => removeWork(tx, PERSON, slotOf(1), START + 7 * DAY, deps));
  expect(w.store.at(ledgerAt('pw1', '2027-W11'))).toMatchObject({ workMinutes: 0, version: 2 });
});

it('[R-HRS-043] only the unit admin changes an allocation, with a fixed code and an audit trail', async () => {
  const w = makeWorld();
  const set = (ctx: Ctx, minutes: number, reason: string) =>
    w.run((_t, deps) => setAllocation(ctx, PERSON, UNIT_PATH, WEEK, minutes, reason, deps));
  expect(await codeOf(set(worker, 100, 'correction'))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(set(admin, 100, 'free text'))).toBe('INVALID_INPUT');
  await set(admin, 100, 'correction');
  await set(admin, 250, 'workload_change');
  const trail = w.store
    .paths('orgs/orgA/audit/')
    .map((p) => w.store.at(p) as Record<string, unknown>)
    .filter((e) => e['action'] === 'ledger.setAllocation');
  expect(
    trail.map((e) => [
      e['before'],
      (e['after'] as { allocatedMinutes: number }).allocatedMinutes,
      e['reason'],
    ]),
  ).toEqual(
    expect.arrayContaining([
      [{ allocatedMinutes: 600 }, 100, 'correction'], // before: the default (L6)
      [{ allocatedMinutes: 100 }, 250, 'workload_change'],
    ]),
  );
  expect(trail).toHaveLength(2);
});

it('[R-HRS-070] every reader of the week agrees on an excluded no-show: ledger, own week and unit hours', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps));
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(2), 'u1', START, 90, deps));
  await w.run((tx, deps) => excludeWork(tx, PERSON, slotOf(1), START, deps));
  const own = await w.run((_t, deps) => readOwnWeek(worker, WEEK, deps));
  const unit = await w.run((_t, deps) => readUnitHours(admin, UNIT_PATH, WEEK, deps));
  const stored = w.store.at(ledgerAt()) as { workMinutes: number };
  expect([stored.workMinutes, own.workMinutes, unit.rows[0]?.workMinutes]).toEqual([90, 90, 90]);
});
