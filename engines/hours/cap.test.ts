import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  ledgerAt,
  makeWorld,
  slotOf,
  type World,
} from './testing.fakes';

const set = (w: World, minutes: number, reason = 'planned_grading', week = WEEK) =>
  w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, week, minutes, reason, deps));
const withWork = (w: World, minutes: number) =>
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 600, u2: 300 },
    workMinutes: minutes,
    entries: [{ slotPath: slotOf(1), unitId: 'u1', minutes }],
    version: 1,
  });

it('[R-HRS-048] refuses a change that puts allocated plus work over the soft limit', async () => {
  const w = makeWorld();
  withWork(w, 300); // u2 300 + work 300 leave 600 for u1
  expect(await codeOf(set(w, 601))).toBe('HOUR_CAP_SOFT');
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 600 }, version: 1 });
  expect(await codeOf(set(w, 600))).toBe('OK');
});

it('[R-HRS-048] counts every unit default and the work, not only the unit being changed', async () => {
  const w = makeWorld();
  expect(await codeOf(set(w, 901))).toBe('HOUR_CAP_SOFT'); // u2 default 300 counts
  expect(await codeOf(set(w, 900))).toBe('OK');
});

it('[R-HRS-048] refuses a past week unless the reason is correction', async () => {
  const w = makeWorld();
  w.clock = START + 8 * DAY;
  for (const reason of ['planned_grading', 'workload_change']) {
    expect(await codeOf(set(w, 100, reason))).toBe('WEEK_IN_PAST');
  }
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
  expect(await codeOf(set(w, 100, 'correction'))).toBe('OK');
  expect(await codeOf(set(w, 100, 'planned_grading', '2027-W11'))).toBe('OK');
});

it('[R-HRS-048] a successful change emits ledger.allocationChanged', async () => {
  const w = makeWorld();
  await set(w, 450);
  const events = w.store.paths('orgs/orgA/domainEvents/').map((p) => w.store.at(p));
  expect(events).toEqual([
    expect.objectContaining({
      type: 'ledger.allocationChanged',
      payload: expect.objectContaining({ personId: 'pw1', allocatedMinutes: 450 }) as unknown,
    }),
  ]);
});
