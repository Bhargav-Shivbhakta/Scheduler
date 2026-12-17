import { describe, expect, it } from 'vitest';
import { endExclusive, lastDayOf, startOfDay } from './access-time';
import { checkDates } from './access-temp';

const LA = 'America/Los_Angeles';
const HOUR = 3_600_000;

describe('access instants (org zone, DST-safe)', () => {
  it('[R-ACC-034] the end is 00:00 org time on the next day, so access ends at 23:59:59.999', () => {
    expect(endExclusive('2026-05-21', LA)).toBe('2026-05-22T07:00:00.000Z');
    expect(lastDayOf('2026-05-22T07:00:00.000Z', LA)).toBe('2026-05-21');
  });
  it('[R-ACC-034] the spring-forward day is 23 hours long and the fall-back day 25', () => {
    const spring =
      Date.parse(endExclusive('2027-03-14', LA)) - Date.parse(startOfDay('2027-03-14', LA));
    const fall =
      Date.parse(endExclusive('2027-11-07', LA)) - Date.parse(startOfDay('2027-11-07', LA));
    expect(spring).toBe(23 * HOUR);
    expect(fall).toBe(25 * HOUR);
  });
  it("[R-ACC-039] an end date is allowed up to the term's last day and refused a day later (P-68)", () => {
    expect(() => checkDates('2026-01-05', '2026-05-21', '2026-01-05', '2026-05-21')).not.toThrow();
    expect(() => checkDates('2026-01-05', '2026-05-22', '2026-01-05', '2026-05-21')).toThrow(
      /last day of the term, 2026-05-21/,
    );
    expect(() => checkDates('2026-01-05', '2026-01-06', '2026-01-05', null)).toThrow(
      /no term set up/,
    );
  });
  it('[R-ACC-032] a start is refused before today and more than 90 days ahead; an end before the start too', () => {
    expect(() => checkDates('2026-01-04', '2026-02-01', '2026-01-05', '2026-12-31')).toThrow();
    expect(() => checkDates('2026-04-05', '2026-05-01', '2026-01-05', '2026-12-31')).not.toThrow();
    expect(() => checkDates('2026-04-06', '2026-05-01', '2026-01-05', '2026-12-31')).toThrow();
    expect(() => checkDates('2026-02-01', '2026-01-31', '2026-01-05', '2026-12-31')).toThrow();
  });
});
