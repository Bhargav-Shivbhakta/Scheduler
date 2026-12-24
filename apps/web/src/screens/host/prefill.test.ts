import { expect, it } from 'vitest';
import type { HostOffering } from '../../api/types';
import { dayOf, draftOf, hhmm, instantsOf, prefillFrom } from './prefill';

const TZ = 'America/Los_Angeles';
const offering = (weekday: number): HostOffering => ({
  offeringPath: 'orgs/o1/units/u1/offerings/cs150',
  courseCode: 'CS 150',
  title: 'Intro',
  unit: { id: 'u1', name: 'Computer Science' },
  meeting: { weekday, startMinute: 540, endMinute: 615, room: 'GMCS 333' },
});

it('[R-UX-072] pre-fills the next class meeting at least 8 days out, at the meeting times, in the org zone', () => {
  const now = Date.parse('2026-12-16T18:00:00Z');
  const d = prefillFrom(offering(2), now, TZ);
  expect(d).toEqual({ date: '2026-12-29', start: '09:00', end: '10:15' });
  expect(prefillFrom(offering(3), now, TZ).date).toBe('2026-12-30');
});

it('[R-UX-076] the entered times become UTC in the org zone: PST in winter, PDT in summer', () => {
  expect(instantsOf({ date: '2026-12-29', start: '09:00', end: '10:15' }, TZ)).toEqual({
    startsAt: '2026-12-29T17:00:00.000Z',
    endsAt: '2026-12-29T18:15:00.000Z',
  });
  expect(instantsOf({ date: '2027-06-01', start: '09:00', end: '10:15' }, TZ).startsAt).toBe(
    '2027-06-01T16:00:00.000Z',
  );
});

it('[R-UX-076] an exam across midnight ends on the next day; across the DST day it keeps real minutes', () => {
  const t = instantsOf({ date: '2026-12-29', start: '22:00', end: '00:30' }, TZ);
  expect(Date.parse(t.endsAt) - Date.parse(t.startsAt)).toBe(150 * 60_000);
  expect(dayOf(Date.parse(t.endsAt), TZ)).toBe('2026-12-30');
  const spring = instantsOf({ date: '2027-03-14', start: '01:30', end: '03:30' }, TZ);
  expect(Date.parse(spring.endsAt) - Date.parse(spring.startsAt)).toBe(60 * 60_000);
  const fall = instantsOf({ date: '2027-11-07', start: '01:50', end: '03:00' }, TZ);
  expect(Date.parse(fall.endsAt) - Date.parse(fall.startsAt)).toBeGreaterThanOrEqual(70 * 60_000);
});

it('[R-UX-072] an existing exam reads back as the same wall-clock entries', () => {
  expect(draftOf('2026-12-29T17:00:00.000Z', '2026-12-29T18:15:00.000Z', TZ)).toEqual({
    date: '2026-12-29',
    start: '09:00',
    end: '10:15',
  });
  expect(hhmm(75)).toBe('01:15');
});
