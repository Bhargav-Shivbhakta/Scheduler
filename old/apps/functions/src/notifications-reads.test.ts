import { expect, it } from 'vitest';
import { createAlertSource } from './notifications-alert-source';
import { createAudiencePort } from './notifications-audience';
import { MemoryFirestore } from './memory-firestore.fakes';
import {
  EVENT_PATH,
  HOUR,
  ORG,
  START,
  UNIT_PATH,
  person,
  seedWorld,
} from './notifications-world.fakes';

const fresh = () => {
  const db = new MemoryFirestore();
  seedWorld(db);
  return db;
};
const iso = (ms: number) => new Date(ms).toISOString();

it('[R-ALR-007] pages through the unit and lists only workers Rules lets claim, with a cursor to the next page', async () => {
  const db = fresh();
  const port = createAudiencePort(db.asFirestore());
  const first = await port.eligibleWorkers(ORG, EVENT_PATH, null, 3);
  expect(first.next).not.toBeNull();
  const second = await port.eligibleWorkers(ORG, EVENT_PATH, first.next, 3);
  const everyone = [...first.personIds, ...second.personIds].sort();
  expect(everyone).toEqual(['w1', 'w3']);
  expect(second.next).toBeNull();
});

it('[R-ALR-007] refuses a target in another organization and lists nobody once the event has no open slot', async () => {
  const db = fresh();
  const port = createAudiencePort(db.asFirestore());
  await expect(port.eligibleWorkers('o2', EVENT_PATH, null, 10)).rejects.toThrow('MISMATCH');
  db.seed(`${EVENT_PATH}/slots/s1`, {
    ...(db.docs.get(`${EVENT_PATH}/slots/s1`) as object),
    state: 'assigned',
  });
  db.seed(`${EVENT_PATH}/slots/s2`, {
    ...(db.docs.get(`${EVENT_PATH}/slots/s2`) as object),
    state: 'assigned',
  });
  expect((await port.eligibleWorkers(ORG, EVENT_PATH, null, 10)).personIds).toEqual([]);
});

it('lists the organization workers once each, only active worker memberships, in pages', async () => {
  const db = fresh();
  person(db, 'w4', ['worker'], false);
  person(db, 'w5', ['worker', 'host']);
  const port = createAudiencePort(db.asFirestore());
  const one = await port.activeWorkers(ORG, null, 2);
  expect(one.next).toBe('w2');
  const two = await port.activeWorkers(ORG, one.next, 2);
  const three = await port.activeWorkers(ORG, two.next, 2);
  expect([...one.personIds, ...two.personIds, ...three.personIds]).toEqual([
    'w1',
    'w2',
    'w3',
    'w5',
  ]);
  expect(three.next).toBeNull();
});

it('[R-ALR-011] offers a locked event with open slots once its threshold is due and has no mark', async () => {
  const db = fresh();
  const source = createAlertSource(db.asFirestore());
  expect(await source.candidates(iso(START - 80 * HOUR), 10)).toEqual([]);
  const [c] = await source.candidates(iso(START - 72 * HOUR), 10);
  expect(c).toMatchObject({
    path: EVENT_PATH,
    unfilledSlots: 2,
    alertsSent: [],
    alertHours: [72, 48, 24],
  });
  db.seed(`orgs/${ORG}/alertMarks/e1_t72`, { threshold: 72 });
  expect(await source.candidates(iso(START - 72 * HOUR), 10)).toEqual([]);
  expect(await source.candidates(iso(START - 49 * HOUR), 10)).toEqual([]);
  expect(await source.candidates(iso(START - 48 * HOUR), 10)).toHaveLength(1);
});

it('[R-ALR-011] never offers a threshold Calendar already marked, a full event, a started event or more than asked', async () => {
  const db = fresh();
  const source = createAlertSource(db.asFirestore());
  const event = db.docs.get(EVENT_PATH) as object;
  db.seed(EVENT_PATH, { ...event, alertsSent: [72] });
  expect(await source.candidates(iso(START - 72 * HOUR), 10)).toEqual([]);
  db.seed(EVENT_PATH, { ...event, alertsSent: [] });
  expect(await source.candidates(iso(START + HOUR), 10)).toEqual([]);
  for (const n of [1, 2])
    db.seed(`${EVENT_PATH}/slots/s${n}`, {
      ...(db.docs.get(`${EVENT_PATH}/slots/s${n}`) as object),
      state: 'assigned',
    });
  expect(await source.candidates(iso(START - 72 * HOUR), 10)).toEqual([]);
  const other = fresh();
  other.seed(`${UNIT_PATH}/events/e2`, { ...(other.docs.get(EVENT_PATH) as object) });
  other.seed(`${UNIT_PATH}/events/e2/slots/s1`, other.docs.get(`${EVENT_PATH}/slots/s1`) as object);
  expect(
    await createAlertSource(other.asFirestore()).candidates(iso(START - 72 * HOUR), 1),
  ).toHaveLength(1);
});

it('keeps only the alert hours that have a template, and skips a unit with none', async () => {
  const db = fresh();
  const policy = db.docs.get(`${UNIT_PATH}/policies/current`) as object;
  db.seed(`${UNIT_PATH}/policies/current`, { ...policy, alertHours: [96, 24, 5] });
  const [c] = await createAlertSource(db.asFirestore()).candidates(iso(START - 24 * HOUR), 5);
  expect(c?.alertHours).toEqual([24]);
  db.seed(`${UNIT_PATH}/policies/current`, { ...policy, alertHours: 'bad' });
  expect(await createAlertSource(db.asFirestore()).candidates(iso(START - 24 * HOUR), 5)).toEqual(
    [],
  );
});

it('[R-NOT-030] a re-offer waits while the event is still being changed, then lists the eligible workers', async () => {
  const db = fresh();
  const event = db.docs.get(EVENT_PATH) as object;
  db.seed(EVENT_PATH, { ...event, status: 'changing' });
  const port = createAudiencePort(db.asFirestore());
  expect(await port.eligibleWorkers(ORG, EVENT_PATH, 'c1', 10)).toEqual({
    personIds: [],
    next: 'c1',
    hold: true,
  });
  db.seed(EVENT_PATH, { ...event, status: 'locked' });
  expect((await port.eligibleWorkers(ORG, EVENT_PATH, null, 10)).hold).toBeUndefined();
});
