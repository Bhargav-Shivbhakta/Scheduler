import { expect, it } from 'vitest';
import { createFactsPort, whenOf } from './notifications-facts';
import { createFeedPort } from './notifications-feed';
import { MemoryFirestore } from './memory-firestore.fakes';
import { EVENT_PATH, HOUR, ORG, START, UNIT_PATH, seedWorld } from './notifications-world.fakes';

const fresh = () => {
  const db = new MemoryFirestore();
  seedWorld(db);
  return db;
};
const iso = (ms: number) => new Date(ms).toISOString();

it('[R-ALR-009] gives staffing facts only: course, kind, day, time, room and the number still needed', async () => {
  const db = fresh();
  const facts = createFactsPort(db.asFirestore());
  expect(await facts.staffing(ORG, `${EVENT_PATH}/slots/s1`, 'w1')).toEqual({
    course: 'CS 160',
    kind: 'final',
    day: 'Wed, Mar 10',
    time: '10:00 AM to 11:00 AM',
    room: 'GMCS 333',
    needed: 2,
  });
});

it('gives no staffing facts for an event that is gone, not locked, full, elsewhere, or for a non-member', async () => {
  const db = fresh();
  const facts = createFactsPort(db.asFirestore());
  expect(await facts.staffing('o2', EVENT_PATH, 'w1')).toBeUndefined();
  expect(await facts.staffing(ORG, `${UNIT_PATH}/events/gone`, 'w1')).toBeUndefined();
  expect(await facts.staffing(ORG, EVENT_PATH, 'stranger')).toBeUndefined();
  db.seed(`${UNIT_PATH}/memberships/off`, { active: false, roles: ['worker'] });
  expect(await facts.staffing(ORG, EVENT_PATH, 'off')).toBeUndefined();
  const event = db.docs.get(EVENT_PATH) as object;
  db.seed(EVENT_PATH, { ...event, status: 'cancelled' });
  expect(await facts.staffing(ORG, EVENT_PATH, 'w1')).toBeUndefined();
  db.seed(EVENT_PATH, event);
  for (const n of [1, 2])
    db.seed(`${EVENT_PATH}/slots/s${n}`, {
      ...(db.docs.get(`${EVENT_PATH}/slots/s${n}`) as object),
      state: 'assigned',
    });
  expect(await facts.staffing(ORG, EVENT_PATH, 'w1')).toBeUndefined();
});

it('falls back to fixed words when the room or course is unknown, and fails closed without a time zone', async () => {
  const db = fresh();
  db.seed(EVENT_PATH, { ...(db.docs.get(EVENT_PATH) as object), locationIds: [] });
  db.seed(`${UNIT_PATH}/offerings/off1`, {
    termId: 't1',
    hostIds: [],
    pattern: [],
    locationId: null,
    enrollment: 1,
  });
  const facts = createFactsPort(db.asFirestore());
  expect(await facts.staffing(ORG, EVENT_PATH, 'w1')).toMatchObject({
    course: 'Course',
    room: 'to be announced',
  });
  db.seed(`orgs/${ORG}/public/profile`, { name: 'x' });
  await expect(facts.staffing(ORG, EVENT_PATH, 'w1')).rejects.toThrow('time zone');
  expect(whenOf(iso(START), iso(START + HOUR), 'America/Los_Angeles').time).toBe(
    '10:00 AM to 11:00 AM',
  );
});

it('gives numbers only in the personal lines, for the two kinds that have any', async () => {
  const db = fresh();
  const facts = createFactsPort(db.asFirestore());
  const lines = await facts.personal(ORG, 'weekly_summary', { weekKey: '2027-W10' }, 'w1');
  expect(lines).toEqual([
    'Week 2027-W10: 600 minutes allocated.',
    'Week 2027-W10: 0 minutes worked.',
  ]);
  expect(
    await facts.personal(ORG, 'allocation_changed', { unitId: 'u1', weekKey: '2027-W10' }, 'w1'),
  ).toHaveLength(2);
  expect(await facts.personal(ORG, 'shift_changed', { path: EVENT_PATH }, 'w1')).toEqual([]);
});

const assignment = (n: number, start: number) => ({
  slotPath: `${EVENT_PATH}/slots/s${n}`,
  unitId: 'u1',
  eventId: 'e1',
  startsAt: start,
  endsAt: start + HOUR,
  minutes: 90,
  bufferMinutes: 15,
  eventVersion: 3,
});

it("[R-NOT-024] the feed lists only the person's own assignments: course, kind, room, start and end", async () => {
  const db = fresh();
  db.seed(`orgs/${ORG}/people/w1/booking/t1`, {
    assignments: [assignment(1, START), assignment(2, START - 5 * 24 * HOUR), { slotPath: 5 }],
  });
  const feed = createFeedPort(db.asFirestore(), () => START - HOUR);
  const own = await feed.ownAssignments(ORG, 'w1');
  expect(own.active).toBe(true);
  expect(own.items).toEqual([
    {
      uid: expect.stringMatching(/^[0-9a-f]{32}$/),
      summary: 'CS 160 final',
      room: 'GMCS 333',
      startsAt: iso(START),
      endsAt: iso(START + HOUR),
    },
  ]);
  expect(JSON.stringify(own)).not.toMatch(/w1|minutes|h1/);
});

it('[R-NOT-024] the feed stops when the person is removed or holds no worker or host role', async () => {
  const db = fresh();
  const feed = createFeedPort(db.asFirestore(), () => START);
  expect(await feed.ownAssignments(ORG, 'w1')).toMatchObject({ active: true });
  db.seed(`orgs/${ORG}/people/w1`, { status: 'removed' });
  expect(await feed.ownAssignments(ORG, 'w1')).toEqual({ active: false, items: [] });
  db.seed(`${UNIT_PATH}/memberships/a1`, {
    orgId: ORG,
    personId: 'a1',
    roles: ['unit_admin'],
    active: true,
  });
  expect((await feed.ownAssignments(ORG, 'a1')).active).toBe(false);
  expect((await feed.ownAssignments(ORG, 'nobody')).active).toBe(false);
});

it('the feed shows a shift whose event or room is missing with fixed words and no room', async () => {
  const db = fresh();
  db.docs.delete(EVENT_PATH);
  db.seed(`orgs/${ORG}/people/w1/booking/t1`, { assignments: [assignment(1, START)] });
  const own = await createFeedPort(db.asFirestore(), () => START).ownAssignments(ORG, 'w1');
  expect(own.items[0]).toMatchObject({ summary: 'Course shift', room: '' });
});

it('[R-NOT-023] fills the missing check-in and removal sentences from the event, the unit and the organization time zone', async () => {
  const db = fresh();
  db.seed(UNIT_PATH, { name: 'Computer Science' });
  db.seed(`orgs/${ORG}/terms/t1`, { name: 'Spring 2027' });
  const facts = createFactsPort(db.asFirestore());
  const noShow = {
    path: EVENT_PATH,
    confirmUntil: iso(START + 25 * HOUR),
    contestUntil: iso(START + 504 * HOUR),
  };
  expect(await facts.slots(ORG, 'no_checkin_recorded', noShow, 'w1')).toEqual({
    what: 'CS 160, Wed, Mar 10',
    confirmBy: 'Thu, Mar 11, 11:00 AM',
    contestBy: 'Wed, Mar 31, 11:00 AM',
  });
  db.seed(`orgs/${ORG}/domainEvents/sr1`, {
    type: 'person.shiftsReleased',
    payload: { startsAt: [iso(START), iso(START + 24 * HOUR)] },
  });
  const gone = { unitId: 'u1', termId: 't1', endedOn: iso(START), source: 'sr1' };
  expect(await facts.slots(ORG, 'removal_notice', gone, 'w1')).toEqual({
    unit: 'Computer Science',
    term: 'Spring 2027',
    date: 'Wed, Mar 10',
    shifts: 'Wed, Mar 10, 10:00 AM; Thu, Mar 11, 10:00 AM',
  });
  const plain = { unitId: 'u9', termId: 'current', endedOn: iso(START), source: 'none' };
  expect(await facts.slots(ORG, 'removal_notice', plain, 'w1')).toMatchObject({
    unit: 'your unit',
    term: 'the current term',
    shifts: 'None',
  });
});

it('[R-NOT-034] formats the removal date in the organization time zone: 10:00 Pacific on Dec 16 is that day, not the day before (L10-11)', async () => {
  const facts = createFactsPort(fresh().asFirestore());
  const dec16 = {
    unitId: 'u1',
    termId: 'current',
    endedOn: '2026-12-16T18:00:00.000Z',
    source: 'x',
  };
  expect(await facts.slots(ORG, 'removal_notice', dec16, 'w1')).toMatchObject({
    date: 'Wed, Dec 16',
  });
});

it('[R-NOT-023] refuses a notice sentence it cannot fill: bad time, other organization, no time zone, other kind', async () => {
  const db = fresh();
  const facts = createFactsPort(db.asFirestore());
  const bad = { path: EVENT_PATH, confirmUntil: 'x', contestUntil: 'y' };
  await expect(facts.slots(ORG, 'no_checkin_recorded', bad, 'w1')).rejects.toThrow('time');
  const elsewhere = { ...bad, path: EVENT_PATH.replace(ORG, 'o9') };
  await expect(facts.slots(ORG, 'no_checkin_recorded', elsewhere, 'w1')).rejects.toThrow('event');
  await expect(facts.slots(ORG, 'shift_changed', {}, 'w1')).rejects.toThrow('kind');
  db.seed(`orgs/${ORG}/public/profile`, {});
  const gone = { unitId: 'u1', termId: 'current', endedOn: iso(START), source: 'none' };
  await expect(facts.slots(ORG, 'removal_notice', gone, 'w1')).rejects.toThrow('time zone');
});
