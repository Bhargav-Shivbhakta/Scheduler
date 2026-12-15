import { expect, it } from 'vitest';
import { DAY, FakeWorker, slotOf, postEvent } from './testing.fakes';

/** Wed 2027-03-10 10:00 PST. */
const START = Date.UTC(2027, 2, 10, 18, 0);
const NOW = START - 20 * DAY;
const post = (id: string, startsAt: number, extra: Partial<Parameters<typeof postEvent>[0]> = {}) =>
  postEvent({ id, startsAt, lengthMinutes: 50, headcount: 40, now: NOW, ...extra });

it('[R-STF-001, R-STF-002, R-STF-003, R-STF-004, R-STF-005, R-STF-007] posting sizes each event by tier', () => {
  const sizes = [30, 31, 70, 71, 110, 111].map(
    (h) => post('t', START, { headcount: h }).slots.length,
  );
  expect(sizes).toEqual([1, 2, 2, 3, 3, 4]);
});

it('[R-STF-008, R-STF-009] rooms and host extras only add slots', () => {
  expect(post('r', START, { headcount: 20, rooms: 3 }).slots).toHaveLength(3);
  expect(post('x', START, { headcount: 20, extra: 2 }).slots).toHaveLength(3);
  expect(() => post('n', START, { headcount: 20, extra: -1 })).toThrow();
});

it('[R-STF-011, R-STF-012, R-STF-015, R-STF-016] each slot carries the rounded credit', () => {
  const credit = (len: number) => post('c', START, { lengthMinutes: len }).slots[0]?.creditMinutes;
  expect([credit(50), credit(75), credit(60)]).toEqual([90, 120, 90]);
});

it('[R-EXM-002, R-EXM-009, R-EXM-013, R-EXM-021] lock timing decides whether slots open at posting', () => {
  const normal = post('a', START);
  expect(normal.lockAt).toBe(START - 7 * DAY);
  expect([normal.shortNotice, normal.view.status, normal.slots[0]?.state]).toEqual([
    false,
    'scheduled',
    'closed',
  ]);
  const late = post('b', START, { now: START - 3 * DAY });
  expect([late.shortNotice, late.view.status, late.slots[0]?.state]).toEqual([
    true,
    'locked',
    'open',
  ]);
  expect(() => post('p', START, { now: START })).toThrow();
  const w = new FakeWorker('w1');
  const closed = w.claim(normal, slotOf(normal), NOW);
  expect(closed).toEqual({ ok: false, reason: 'EVENT_NOT_LOCKED' });
});

it('[R-CLM-012, R-EXM-016] claims need a locked, unchanged, unstarted event and an open slot', () => {
  const e = post('l', START, { now: START - 3 * DAY });
  const slot = slotOf(e);
  const w = new FakeWorker('w1');
  expect(
    w.claim({ ...e, view: { ...e.view, status: 'changing' } }, slot, START - DAY),
  ).toMatchObject({ reason: 'EVENT_CHANGING' });
  expect(w.claim(e, slot, START)).toMatchObject({ reason: 'EVENT_STARTED' });
  expect(w.claim(e, { ...slot, state: 'assigned' }, START - DAY)).toMatchObject({
    reason: 'SLOT_NOT_OPEN',
  });
  expect(w.claim(e, slot, START - DAY)).toEqual({ ok: true, needsOverCapRequest: false });
});

it('[R-CLM-003, R-CLM-004, R-CLM-005] claims refuse enrollment, busy time and overlapping slots', () => {
  const e = post('c', START, { now: START - 3 * DAY, headcount: 100 });
  const [s0, s1] = [slotOf(e), slotOf(e, 1)];
  const enrolled = new FakeWorker('w1', 600, { enrolledOfferingIds: [e.offeringId] });
  expect(enrolled.claim(e, s0, START - DAY)).toMatchObject({ reason: 'ENROLLED_IN_OFFERING' });
  const busy = new FakeWorker('w2', 600, {
    busy: [{ kind: 'weekly', weekday: 3, startMinute: 600, endMinute: 660 }],
  });
  expect(busy.claim(e, s0, START - DAY)).toMatchObject({ reason: 'TIME_CONFLICT' });
  const w = new FakeWorker('w3');
  expect(w.claim(e, s0, START - DAY)).toMatchObject({ ok: true });
  expect(w.claim(e, s1, START - DAY)).toMatchObject({ reason: 'TIME_CONFLICT' });
});
