import { expect, it } from 'vitest';
import { allocationFor, setAllocation } from './allocation';
import {} from './work';
import {
  PERSON,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  foreignAdmin,
  ledgerAt,
  makeWorld,
  noMfaAdmin,
  otherUnitAdmin,
  worker,
  type World,
} from './testing.fakes';

const set = (w: World, minutes = 480, reason = 'planned_grading', ctx = admin, unit = UNIT_PATH) =>
  w.run((_tx, deps) => setAllocation(ctx, PERSON, unit, WEEK, minutes, reason, deps));
const auditDocs = (w: World) =>
  w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p) as Record<string, unknown>);

it('[R-HRS-011] stores the unit admin allocation and allocationFor returns it', async () => {
  const w = makeWorld();
  expect(await set(w, 480)).toEqual({
    weekKey: WEEK,
    allocatedMinutes: 480,
    previousMinutes: 600, // the default, since none was stored
  });
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 480 }, version: 1 });
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK))).toBe(480);
});

it('[R-HRS-011] falls back to the membership default when none is set, and 0 is not a default', async () => {
  const w = makeWorld();
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK))).toBe(600);
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u2', WEEK))).toBe(300);
  await set(w, 0);
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK))).toBe(0);
  expect(await w.run((tx) => allocationFor(tx, PERSON, 'u1', '2027-W11'))).toBe(600);
});

it('[R-HRS-043] [R-HRS-011] only the unit admin of that unit can set it', async () => {
  const w = makeWorld();
  expect(await codeOf(set(w, 480, 'planned_grading', worker))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(set(w, 480, 'planned_grading', otherUnitAdmin))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(set(w, 480, 'planned_grading', foreignAdmin))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(set(w, 480, 'planned_grading', noMfaAdmin))).toBe('MFA_REQUIRED');
  const aboutOther = w.run((_t, deps) =>
    setAllocation(admin, 'orgs/orgB/people/pw1', UNIT_PATH, WEEK, 5, 'correction', deps),
  );
  expect(await codeOf(aboutOther)).toBe('NOT_AUTHORIZED');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
  expect(auditDocs(w)).toEqual([]);
});

it('[R-HRS-045] accepts whole minutes from 0 to the soft limit and refuses everything else', async () => {
  const w = makeWorld();
  expect(await codeOf(set(w, 0))).toBe('OK');
  expect(await codeOf(set(w, 900))).toBe('OK'); // u2's default of 300 also counts
  expect(await codeOf(set(w, 901))).toBe('HOUR_CAP_SOFT');
  for (const minutes of [-1, 1.5, Number.NaN, Infinity, '60' as unknown as number]) {
    expect(await codeOf(set(w, minutes))).toBe('INVALID_INPUT');
  }
});

it('uses the soft limit of the organization, not a constant', async () => {
  const w = makeWorld();
  w.store.seed('orgs/orgA/policy/current', {
    softWeeklyMinutes: 1000,
    hardWorkWeeklyMinutes: 500,
  });
  expect(await codeOf(set(w, 701))).toBe('HOUR_CAP_SOFT'); // u2 default 300 counts too
  expect(await codeOf(set(w, 700))).toBe('OK');
});

it('[R-HRS-043] accepts only the fixed reason codes, never free text', async () => {
  const w = makeWorld();
  for (const reason of ['planned_grading', 'workload_change', 'correction']) {
    expect(await codeOf(set(w, 100, reason))).toBe('OK');
  }
  for (const reason of [
    'because the student asked',
    '',
    'over_limit_approval',
    7 as unknown as string,
  ]) {
    expect(await codeOf(set(w, 100, reason))).toBe('INVALID_INPUT');
  }
});
