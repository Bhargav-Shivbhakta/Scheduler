import { expect, it } from 'vitest';
import { prefillFromOffering } from './prefill';
import { DAY, HOUR, START } from './testing.fakes';

const TZ = 'America/Los_Angeles';
const offering = {
  pattern: [
    { isoWeekday: 3, startMinute: 600, endMinute: 675 },
    { isoWeekday: 1, startMinute: 840, endMinute: 915 },
  ],
  locationId: 'room1',
};

it('[R-EXM-008] gives the next class meeting: date, start, length and room', () => {
  const fill = prefillFromOffering(offering, START - 2 * DAY, TZ);
  expect(fill).toEqual({
    startsAt: '2027-03-08T22:00:00.000Z',
    endsAt: '2027-03-08T23:15:00.000Z',
    locationIds: ['room1'],
  });
});

it('[R-EXM-008] skips a meeting that has already started and rolls to the next one', () => {
  expect(prefillFromOffering(offering, START, TZ).startsAt).toBe('2027-03-15T21:00:00.000Z');
  expect(prefillFromOffering(offering, START - HOUR, TZ).startsAt).toBe('2027-03-10T18:00:00.000Z');
});

it('[R-EXM-008] has no room when the offering has none, and refuses a course with no meeting time', () => {
  expect(prefillFromOffering({ ...offering, locationId: null }, START, TZ).locationIds).toEqual([]);
  expect(() => prefillFromOffering({ pattern: [], locationId: null }, START, TZ)).toThrow(
    'no meeting time',
  );
});

it('[R-EXM-008] refuses a bad meeting pattern and a bad time zone', () => {
  const bad = { pattern: [{ isoWeekday: 9, startMinute: 0, endMinute: 10 }], locationId: null };
  expect(() => prefillFromOffering(bad, START, TZ)).toThrow();
  expect(() => prefillFromOffering(offering, START, 'Mars/Base')).toThrow();
});
