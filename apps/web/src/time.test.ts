import { expect, it } from 'vitest';
import {
  formatDateTime,
  formatHours,
  formatRange,
  minuteToClock,
  toMinuteOfDay,
  zonedToUtc,
} from './time';

const LA = 'America/Los_Angeles';

it('writes ranges out in the organization time zone, one meridiem when shared', () => {
  expect(formatRange('2026-12-16T17:00:00Z', '2026-12-16T19:00:00Z', LA)).toBe(
    'Wed, Dec 16, 9:00 to 11:00 AM PST',
  );
  expect(formatRange('2026-12-16T19:30:00Z', '2026-12-16T21:30:00Z', LA)).toBe(
    'Wed, Dec 16, 11:30 AM to 1:30 PM PST',
  );
  expect(formatDateTime('2026-12-16T17:00:00Z', LA)).toBe('Wed, Dec 16, 9:00 AM PST');
});

it('converts wall-clock times to UTC across the daylight-saving change', () => {
  expect(zonedToUtc('2026-12-16', '09:00', LA)).toBe('2026-12-16T17:00:00.000Z');
  expect(zonedToUtc('2026-07-01', '09:00', LA)).toBe('2026-07-01T16:00:00.000Z');
  expect(zonedToUtc('2026-03-08', '10:00', LA)).toBe('2026-03-08T17:00:00.000Z');
  expect(zonedToUtc('2026-03-08', '01:30', LA)).toBe('2026-03-08T09:30:00.000Z');
});

it('writes whole-minute durations as words', () => {
  expect(formatHours(1200)).toBe('20 hours');
  expect(formatHours(60)).toBe('1 hour');
  expect(formatHours(810)).toBe('13 hours 30 minutes');
  expect(formatHours(45)).toBe('45 minutes');
  expect(formatHours(0)).toBe('0 hours');
});

it('converts clock strings and minutes of the day', () => {
  expect(toMinuteOfDay('09:30')).toBe(570);
  expect(minuteToClock(570)).toBe('9:30 AM');
  expect(minuteToClock(1020)).toBe('5:00 PM');
});
