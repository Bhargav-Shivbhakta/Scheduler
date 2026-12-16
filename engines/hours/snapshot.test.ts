import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { moveWork, removeWork } from './work';
import { addWork } from './work';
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

const audits = (w: World, action: string) =>
  w.store
    .paths('orgs/orgA/audit/')
    .map((p) => w.store.at(p) as Record<string, unknown>)
    .filter((e) => e['action'] === action);
const SNAP = [
  { unitId: 'u1', allocatedMinutes: 600 },
  { unitId: 'u2', allocatedMinutes: 300 },
];
const defaults = (w: World, u1: number) =>
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: u1,
  });

it('[R-HRS-047] the first work write snapshots every unit allocation and audits the snapshot', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 600, u2: 300 } });
  expect(audits(w, 'ledger.weekOpened')).toEqual([
    expect.objectContaining({
      actorId: 'pa1',
      after: { weekKey: WEEK, snapshot: SNAP },
      subjectIds: ['pw1'],
    }),
  ]);
});

it('[R-HRS-047] later default changes never alter a week that was already written', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps));
  defaults(w, 100);
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(2), 'u1', START, 60, deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 600, u2: 300 } });
  expect(audits(w, 'ledger.weekOpened')).toHaveLength(1);
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(3), 'u1', START + 7 * DAY, 60, deps));
  expect(w.store.at(ledgerAt('pw1', '2027-W11'))).toMatchObject({
    allocatedByUnit: { u1: 100, u2: 300 },
  });
});

it('[R-HRS-047] an allocation change that opens the week snapshots and audits it too', async () => {
  const w = makeWorld();
  await w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, WEEK, 200, 'correction', deps));
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 200, u2: 300 } });
  const entry = audits(w, 'ledger.setAllocation')[0] as { after: { snapshot: object[] } };
  expect(entry.after.snapshot).toEqual(SNAP);
  await w.run((_t, deps) => setAllocation(admin, PERSON, UNIT_PATH, WEEK, 100, 'correction', deps));
  const last = audits(w, 'ledger.setAllocation').filter(
    (e) => (e['after'] as { allocatedMinutes: number }).allocatedMinutes === 100,
  );
  expect(last[0]).not.toHaveProperty('after.snapshot');
});

it('[R-HRS-047] a move into a new week snapshots that week; removing work never opens one', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps));
  await w.run((tx, deps) => moveWork(tx, PERSON, slotOf(1), START, START + 7 * DAY, 60, deps));
  expect(w.store.at(ledgerAt('pw1', '2027-W11'))).toMatchObject({
    allocatedByUnit: { u1: 600, u2: 300 },
  });
  expect(audits(w, 'ledger.weekOpened')).toHaveLength(2);
  await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(5), START + 30 * DAY, deps));
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toHaveLength(2);
});

it('[R-HRS-047] the first write fails closed when a worker membership has no default', async () => {
  const w = makeWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: ['worker'], active: true });
  const call = w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 60, deps));
  await expect(call).rejects.toMatchObject({ code: 'MEMBERSHIP_INVALID' });
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});
