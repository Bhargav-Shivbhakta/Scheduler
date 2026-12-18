import { expect, it } from 'vitest';
import {
  addDays,
  mondayOf,
  mondayOfKey,
  partsOfWeek,
  recentMondays,
  todayIn,
  weekKeyOf,
} from './week';

it('[R-UX-087] ISO week keys: 2026 has a week 53, 2027 has not', () => {
  expect(weekKeyOf('2026-12-14')).toBe('2026-W51');
  expect(weekKeyOf('2026-12-28')).toBe('2026-W53');
  expect(weekKeyOf('2027-01-03')).toBe('2026-W53');
  expect(weekKeyOf('2027-01-04')).toBe('2027-W01');
  expect(mondayOfKey('2026-W53')).toBe('2026-12-28');
  expect(mondayOfKey('2027-W53')).toBeUndefined();
  expect(mondayOfKey('nonsense')).toBeUndefined();
});

it('[R-UX-087] a week inside a month is one part; a week across a month end is two, cut at the end', () => {
  expect(partsOfWeek('2026-12-14')).toHaveLength(1);
  const [a, b] = partsOfWeek('2026-12-28');
  expect([a?.startDate, a?.endDate, a?.monthKey]).toEqual(['2026-12-28', '2026-12-31', '2026-12']);
  expect([b?.startDate, b?.endDate, b?.monthKey]).toEqual(['2027-01-01', '2027-01-03', '2027-01']);
  expect(a?.weekKey).toBe(b?.weekKey);
});

it('[R-UX-087] a month that ends on a Wednesday splits the week after Wednesday', () => {
  const [a, b] = partsOfWeek('2026-09-28');
  expect([a?.startDate, a?.endDate]).toEqual(['2026-09-28', '2026-09-30']);
  expect([b?.startDate, b?.endDate]).toEqual(['2026-10-01', '2026-10-04']);
});

it('[R-UX-087] a leap-year February end splits correctly', () => {
  const [a, b] = partsOfWeek('2028-02-28');
  expect([a?.endDate, b?.startDate]).toEqual(['2028-02-29', '2028-03-01']);
});

it('[R-UX-087] today is the date in the organization zone, across midnight and the DST days', () => {
  const la = 'America/Los_Angeles';
  expect(todayIn(Date.parse('2026-12-17T07:59:59Z'), la)).toBe('2026-12-16');
  expect(todayIn(Date.parse('2026-12-17T08:00:00Z'), la)).toBe('2026-12-17');
  expect(todayIn(Date.parse('2027-03-14T09:59:59Z'), la)).toBe('2027-03-14');
  expect(todayIn(Date.parse('2027-11-07T08:30:00Z'), la)).toBe('2027-11-07');
  expect(todayIn(Date.parse('2027-03-14T07:00:00Z'), 'Pacific/Auckland')).toBe('2027-03-14');
});

it('[R-UX-087] the picker lists the last weeks newest first, each a Monday', () => {
  const weeks = recentMondays('2026-12-16', 4);
  expect(weeks).toEqual(['2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23']);
  for (const w of weeks) expect(mondayOf(w)).toBe(w);
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});
