import { expect, it } from 'vitest';
import { weekKeyFor } from '../rules';
import { allocationFor, setAllocation } from './allocation';
import { lowerAllocationForApproval } from './approval';
import { readOwnWeek, readUnitHours } from './reads';
import { ledgerView } from './view';
import { addWork, moveWork, removeWork } from './work';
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
  worker,
} from './testing.fakes';

const UNITS = ['u1', 'u2'];

it('[R-HRS-011] allocation set by the admin or defaulted from the membership drives the ledger view', async () => {
  const w = makeWorld();
  expect(await w.run((tx) => ledgerView(tx, PERSON, WEEK, UNITS))).toEqual({
    allocatedMinutes: 900,
    workMinutes: 0,
  });
  await w.run((_t, deps) =>
    setAllocation(admin, PERSON, UNIT_PATH, WEEK, 120, 'workload_change', deps),
  );
  await w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', START, 180));
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK))).toBe(120);
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', '2027-W11'))).toBe(600);
  expect(await w.run((tx) => ledgerView(tx, PERSON, WEEK, UNITS))).toEqual({
    allocatedMinutes: 420, // 120 set in u1 + 300 default in u2
    workMinutes: 180,
  });
  const week = await w.run((_t, deps) => readOwnWeek(worker, WEEK, deps));
  expect(week).toMatchObject({ allocatedByUnit: { u1: 120 }, workMinutes: 180 });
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
  await w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', tuesday, 60));
  await w.run((tx) => addWork(tx, PERSON, slotOf(2), 'u1', START, 90));
  expect(w.store.at(ledgerAt('pw1', tuesdayKey))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(ledgerAt('pw1', wednesdayKey))).toMatchObject({ workMinutes: 90 });
  const moved = await w.run((tx) => moveWork(tx, PERSON, slotOf(1), tuesday, START + DAY, 60));
  expect(moved).toMatchObject({ fromWeekKey: tuesdayKey, toWeekKey: wednesdayKey });
  expect(await w.run((tx) => ledgerView(tx, PERSON, wednesdayKey, []))).toMatchObject({
    workMinutes: 150,
  });
  expect(w.store.at(ledgerAt('pw1', tuesdayKey))).toMatchObject({ workMinutes: 0, entries: [] });
});

it('[R-HRS-036] the whole claim, drop, change and approval flow treats two people the same', async () => {
  const w = makeWorld();
  const flows = [];
  for (const pid of ['pw1', 'pw4']) {
    w.store.seed(`${UNIT_PATH}/memberships/${pid}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 600,
    });
    w.store.seed(`orgs/orgA/units/u2/memberships/${pid}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 300,
    });
    const person = `orgs/orgA/people/${pid}`;
    await w.run((tx) => addWork(tx, person, slotOf(1), 'u1', START, 400));
    await w.run((tx) => removeWork(tx, person, slotOf(1), START));
    await w.run((tx) => addWork(tx, person, slotOf(1), 'u1', START, 400));
    const input = {
      slotPath: slotOf(9),
      startsAt: START,
      minutes: 120,
      requestExpiresAt: START - DAY,
      unitIds: UNITS,
    };
    const res = await w.run((tx, deps) =>
      lowerAllocationForApproval(tx, admin, person, UNIT_PATH, input, deps),
    );
    flows.push({ res, ledger: w.store.at(ledgerAt(pid)) });
  }
  expect(flows[0]).toEqual(flows[1]);
  expect(flows[0]?.res).toMatchObject({ ok: true, reducedByMinutes: 220 });
});

it('a unit admin sees the approved person, with the audit trail of every read and change', async () => {
  const w = makeWorld();
  await w.run((tx) => addWork(tx, PERSON, slotOf(1), 'u1', START, 400));
  const input = {
    slotPath: slotOf(9),
    startsAt: START,
    minutes: 120,
    requestExpiresAt: START - DAY,
    unitIds: UNITS,
  };
  await w.run((tx, deps) => lowerAllocationForApproval(tx, admin, PERSON, UNIT_PATH, input, deps));
  const unit = await w.run((_t, deps) => readUnitHours(admin, UNIT_PATH, WEEK, deps));
  expect(unit.rows).toEqual([
    {
      personId: 'pw1',
      allocatedMinutes: 380,
      allocationSource: 'set',
      workMinutes: 520,
      overSoftLimitAcrossUnits: false, // u2's default is not counted here (documented)
    },
  ]);
  const actions = w.store
    .paths('orgs/orgA/audit/')
    .map((p) => (w.store.at(p) as { action: string }).action)
    .sort();
  expect(actions).toEqual(['ledger.allocationLowered', 'read']);
});
