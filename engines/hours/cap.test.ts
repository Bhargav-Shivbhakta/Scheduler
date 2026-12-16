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

it('[R-HRS-048] a decrease is always allowed, even when the week is already over the limit', async () => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 800, u2: 300 },
    workMinutes: 300,
    entries: [{ slotPath: slotOf(1), unitId: 'u1', minutes: 300 }],
    version: 1,
  }); // 800 + 300 + 300 = 1400, over 1200
  expect(await codeOf(set(w, 801))).toBe('HOUR_CAP_SOFT');
  expect(await codeOf(set(w, 800))).toBe('OK'); // no increase
  expect(await codeOf(set(w, 700))).toBe('OK');
  expect(await codeOf(set(w, 0))).toBe('OK');
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 0 } });
  expect(w.store.at(ledgerAt())).not.toHaveProperty('overSoftLimit');
});

it('[R-HRS-048] a correction may raise past the limit: allowed, flagged on the ledger and reported', async () => {
  const w = makeWorld();
  withWork(w, 300); // 600 + 300 + 300 = 1200, at the limit
  expect(await codeOf(set(w, 601))).toBe('HOUR_CAP_SOFT');
  expect(await codeOf(set(w, 601, 'correction'))).toBe('OK');
  expect(w.store.at(ledgerAt())).toMatchObject({
    allocatedByUnit: { u1: 601 },
    overSoftLimit: true,
  });
  const events = w.store
    .paths('orgs/orgA/domainEvents/')
    .map((p) => w.store.at(p) as { type: string; payload: Record<string, unknown> });
  const over = events.filter((e) => e.type === 'ledger.overSoftLimit');
  expect(over).toHaveLength(1);
  expect(over[0]?.payload).toMatchObject({
    personId: PERSON.split('/')[3],
    unitId: 'u1',
    weekKey: WEEK,
  });
  const audit = w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p) as { action: string });
  expect(audit.some((a) => a.action === 'ledger.overSoftLimit')).toBe(true);
});

it('[R-HRS-048] a correction that stays within the limit is not flagged and sends no notice', async () => {
  const w = makeWorld();
  withWork(w, 300);
  expect(await codeOf(set(w, 500, 'correction'))).toBe('OK');
  expect(w.store.at(ledgerAt())).not.toHaveProperty('overSoftLimit');
  const types = w.store
    .paths('orgs/orgA/domainEvents/')
    .map((p) => (w.store.at(p) as { type: string }).type);
  expect(types).toEqual(['ledger.allocationChanged']);
});
