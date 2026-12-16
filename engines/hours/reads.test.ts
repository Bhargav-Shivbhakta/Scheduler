import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { readOwnWeek, readUnitHours } from './reads';
import { addWork } from './work';
import {
  PERSON,
  PID,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  ledgerAt,
  makeWorld,
  noMfaAdmin,
  otherUnitAdmin,
  slotOf,
  worker,
  type World,
} from './testing.fakes';

const audits = (w: World) =>
  w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p) as Record<string, unknown>);
const own = (w: World, week = WEEK, ctx = worker) =>
  w.run((_t, deps) => readOwnWeek(ctx, week, deps));
const unit = (w: World, ctx = admin, week = WEEK) =>
  w.run((_t, deps) => readUnitHours(ctx, UNIT_PATH, week, deps));

async function busyWeek() {
  const w = makeWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/pw2`, {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: 100,
  });
  w.store.seedMember(`${UNIT_PATH}/memberships/pw3`, { roles: ['worker'], active: false });
  w.store.seedMember(`${UNIT_PATH}/memberships/ph1`, { roles: ['host'], active: true });
  await w.run((_t, deps) =>
    setAllocation(otherUnitAdmin, PERSON, 'orgs/orgA/units/u2', WEEK, 150, 'correction', deps),
  );
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 120, deps));
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(2, 'u2'), 'u2', START, 400, deps));
  return w;
}

it('[R-HRS-044] returns the whole own week and logs a self disclosure in the same transaction', async () => {
  const w = await busyWeek();
  const before = audits(w).length;
  const week = await own(w);
  expect(week).toMatchObject({
    weekKey: WEEK,
    workMinutes: 520,
    allocatedByUnit: { u1: 600, u2: 150 },
    entries: [
      { slotPath: slotOf(1), unitId: 'u1', minutes: 120 },
      { slotPath: slotOf(2, 'u2'), unitId: 'u2', minutes: 400 },
    ],
  });
  const added = audits(w).filter((a) => a['action'] === 'read');
  expect(audits(w).length).toBe(before + 1);
  expect(added).toEqual([
    expect.objectContaining({
      actorId: PID,
      target: ledgerAt(),
      subjectIds: [PID],
      recipient: PID,
      recipientKind: 'self',
      basis: 'own_record',
      purpose: 'inspection',
      categories: ['hours'],
    }),
  ]);
});

it('shows a missing ledger as an empty week (version 0) and still logs the read', async () => {
  const w = makeWorld();
  expect(await own(w, '2027-W30')).toEqual({
    weekKey: '2027-W30',
    allocatedByUnit: {},
    workMinutes: 0,
    entries: [],
    version: 0,
  });
  expect(audits(w)).toHaveLength(1);
});

it('[R-HRS-044] returns nothing when the log entry cannot be written', async () => {
  const w = await busyWeek();
  const before = audits(w).length;
  const call = w.run((_t, deps) => readOwnWeek(worker, WEEK, { ...deps, newId: () => 'bad/id' }));
  expect(await codeOf(call)).toBe('INVALID_INPUT');
  expect(audits(w)).toHaveLength(before);
  const noClock = w.run((_t, deps) =>
    readOwnWeek(worker, WEEK, { ...deps, now: () => new Date(Number.NaN) }),
  );
  expect(await codeOf(noClock)).toBe('INVALID_INPUT');
});

it('[R-HRS-045] reads only the caller own ledger and fails closed on bad input', async () => {
  const w = await busyWeek();
  await own(w, WEEK, { ...worker, pid: 'pw2' });
  expect(w.store.readPaths.filter((p) => p.includes('/ledgers/')).pop()).toBe(ledgerAt('pw2'));
  expect(await codeOf(own(w, 'W10'))).toBe('INVALID_INPUT');
  expect(await codeOf(own(w, WEEK, null as never))).toBe('INVALID_INPUT');
  const corrupt = makeWorld();
  corrupt.store.seed(ledgerAt(), { workMinutes: 5 });
  expect(await codeOf(own(corrupt))).toBe('LEDGER_INVALID');
});

it('[R-HRS-044] shows only this unit and one all-units flag, never another unit breakdown', async () => {
  const w = await busyWeek();
  const result = await unit(w);
  expect(result.rows).toEqual([
    {
      personId: 'pw1',
      allocatedMinutes: 600,
      allocationSource: 'default', // a snapshot of the default is not a set value (L5)
      workMinutes: 120,
      overSoftLimitAcrossUnits: true, // 600 + 150 (u2) + 520 work > 1200
    },
    {
      personId: 'pw2',
      allocatedMinutes: 100,
      allocationSource: 'default',
      workMinutes: 0,
      overSoftLimitAcrossUnits: false,
    },
  ]);
  const text = JSON.stringify(result);
  expect(text).not.toContain('u2');
  expect(text).not.toContain('150');
  expect(text).not.toContain('400');
  expect(text).not.toContain('slots');
});

it('reports an explicit allocation of this unit as set', async () => {
  const w = await busyWeek();
  await w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, WEEK, 0, 'correction', deps));
  const row = (await unit(w)).rows[0];
  expect(row).toMatchObject({ allocatedMinutes: 0, allocationSource: 'set' });
});

it('[R-HRS-044] logs one school-official disclosure naming every person returned', async () => {
  const w = await busyWeek();
  await unit(w);
  const log = audits(w).filter((a) => a['action'] === 'read' && a['actorId'] === 'pa1');
  expect(log).toEqual([
    expect.objectContaining({
      target: `${UNIT_PATH}/hours/${WEEK}`,
      unitId: 'u1',
      subjectIds: ['pw1', 'pw2'],
      recipient: 'pa1',
      recipientKind: 'school_official',
      basis: 'legitimate_educational_interest',
      purpose: 'review',
      categories: ['hours'],
    }),
  ]);
});

it('refuses anyone but a unit admin of that unit, before reading any ledger', async () => {
  const w = await busyWeek();
  w.store.readPaths.length = 0;
  for (const ctx of [worker, otherUnitAdmin]) {
    expect(await codeOf(unit(w, ctx))).toBe('NOT_AUTHORIZED');
  }
  expect(await codeOf(unit(w, noMfaAdmin))).toBe('MFA_REQUIRED');
  expect(w.store.readPaths).toEqual([]);
  expect(audits(w).filter((a) => a['actorId'] === 'pw1' && a['action'] === 'read')).toEqual([]);
});

it('returns no rows and logs nothing when the unit has no active workers', async () => {
  const w = makeWorld();
  w.store.docs.delete(`${UNIT_PATH}/memberships/pw1`);
  expect(await unit(w)).toEqual({ unitId: 'u1', weekKey: WEEK, rows: [] });
  expect(audits(w)).toEqual([]);
});

it('[R-HRS-045] refuses a unit with more than 500 workers, and bad paths, weeks and callers', async () => {
  const w = makeWorld();
  for (let i = 0; i < 501; i++) {
    w.store.seedMember(`${UNIT_PATH}/memberships/x${i}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 1,
    });
  }
  expect(await codeOf(unit(w))).toBe('INVALID_INPUT');
  expect(await codeOf(unit(w, admin, 'bad'))).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((_t, d) => readUnitHours(admin, 'orgs/orgA', WEEK, d)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(unit(w, null as never))).toBe('INVALID_INPUT');
});

it('fails closed when an active worker has no valid default', async () => {
  const w = makeWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: ['worker'], active: true });
  expect(await codeOf(unit(w))).toBe('MEMBERSHIP_INVALID');
});
