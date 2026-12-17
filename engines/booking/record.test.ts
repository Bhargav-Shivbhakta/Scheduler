import { expect, it } from 'vitest';
import { isBookingError } from './errors';
import { createBookingRecord } from './record';

const PERSON = 'orgs/o1/people/p1';
const PATH = `${PERSON}/booking/t1`;
const at = () => new Date('2027-01-05T10:00:00.000Z');
const block = { kind: 'weekly', isoWeekday: 1, startMinute: 540, endMinute: 600 } as const;

function store(seed: Record<string, object> = {}) {
  const docs = new Map(Object.entries(seed));
  return {
    docs,
    get: <T>(p: string) => Promise.resolve(docs.get(p) as T | undefined),
    set: (p: string, d: object) => void docs.set(p, structuredClone(d)),
  };
}
const codeOf = async (p: Promise<unknown>): Promise<string> =>
  p.then(
    () => 'OK',
    (e: unknown) => (isBookingError(e) ? e.code : 'UNTYPED'),
  );

it('[R-IMP-015] creates an empty record carrying only the imported fields', async () => {
  const s = store();
  const out = await createBookingRecord(
    s,
    PERSON,
    't1',
    { busyIntervals: [block], enrolledOfferingIds: ['b', 'a', 'a'] },
    at,
  );
  expect(s.docs.get(PATH)).toEqual(out);
  expect(out).toEqual({
    assignments: [],
    busyIntervals: [block],
    enrolledOfferingIds: ['a', 'b'],
    pendingSurveyCount: 0,
    activeHold: null,
    holdsDayKey: null,
    holdsToday: 0,
    pending: [],
    version: 1,
    updatedAt: '2027-01-05T10:00:00.000Z',
    updatedBy: 'system',
  });
});

const claim = {
  slotPath: 'orgs/o1/units/u1/events/e1/slots/s1',
  unitId: 'u1',
  eventId: 'e1',
  startsAt: 1,
  endsAt: 2,
  minutes: 90,
  bufferMinutes: 15,
  eventVersion: 1,
};

it('[R-IMP-015] replaces only busyIntervals and enrolledOfferingIds of an existing record', async () => {
  const s = store({
    [PATH]: {
      assignments: [claim],
      busyIntervals: [],
      enrolledOfferingIds: ['old'],
      pendingSurveyCount: 2,
      activeHold: { slotPath: 'x', until: 5 },
      holdsDayKey: '2027-01-05',
      holdsToday: 1,
      pending: [],
      version: 4,
      updatedAt: '2027-01-01T00:00:00.000Z',
      updatedBy: 'p1',
    },
  });
  const out = await createBookingRecord(
    s,
    PERSON,
    't1',
    { busyIntervals: [block], enrolledOfferingIds: ['new'] },
    at,
  );
  expect(out).toMatchObject({
    assignments: [claim],
    pendingSurveyCount: 2,
    activeHold: { slotPath: 'x', until: 5 },
    holdsDayKey: '2027-01-05',
    holdsToday: 1,
    version: 5,
    busyIntervals: [block],
    enrolledOfferingIds: ['new'],
  });
});

it('rejects a bad person path, term, block or course list and a damaged stored record', async () => {
  const ok = { busyIntervals: [], enrolledOfferingIds: [] };
  const call = (p: string, t: unknown, i: unknown, s = store()) =>
    codeOf(createBookingRecord(s, p, t, i as never, at));
  expect(await call('orgs/o1', 't1', ok)).toBe('INVALID_INPUT');
  expect(await call(PERSON, '../x', ok)).toBe('INVALID_INPUT');
  expect(await call(PERSON, 't1', undefined)).toBe('INVALID_INPUT');
  expect(await call(PERSON, 't1', { ...ok, busyIntervals: 'x' })).toBe('INVALID_INPUT');
  expect(await call(PERSON, 't1', { ...ok, busyIntervals: Array(401).fill(block) })).toBe(
    'INVALID_INPUT',
  );
  expect(await call(PERSON, 't1', { ...ok, busyIntervals: [{ kind: 'weekly' }] })).not.toBe('OK');
  expect(await call(PERSON, 't1', { ...ok, enrolledOfferingIds: 'x' })).toBe('INVALID_INPUT');
  expect(await call(PERSON, 't1', { ...ok, enrolledOfferingIds: ['a/b'] })).toBe('INVALID_INPUT');
  expect(await call(PERSON, 't1', { ...ok, enrolledOfferingIds: Array(201).fill('a') })).toBe(
    'INVALID_INPUT',
  );
  expect(await call(PERSON, 't1', ok, store({ [PATH]: { nonsense: true } }))).toBe(
    'RECORD_INVALID',
  );
});

it('a new record carries an empty `pending` list, which Booking requires on every record, and an existing list is kept', async () => {
  const s = store();
  const none = { busyIntervals: [], enrolledOfferingIds: [] };
  const made = await createBookingRecord(s, PERSON, 't1', none, at);
  expect((made as unknown as { pending: unknown[] }).pending).toEqual([]);
  const waiting = [
    {
      ...claim,
      requestPath: 'orgs/o1/units/u1/overcapRequests/r1',
      weekKey: '2027-W02',
      expiresAt: 3,
      origin: 'claim',
    },
  ];
  s.docs.set(PATH, { ...made, pending: waiting });
  const again = await createBookingRecord(s, PERSON, 't1', none, at);
  expect((again as unknown as { pending: unknown[] }).pending).toEqual(waiting);
});
