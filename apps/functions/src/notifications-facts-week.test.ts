import { expect, it } from 'vitest';
import { weekStart } from './notifications-facts-checkin';

it('[R-HRS-074] the over-limit notice names the first day of the week, not the ISO key', () => {
  expect(weekStart('2027-W10', 'America/Los_Angeles')).toBe('Mon, Mar 8');
  expect(weekStart('2027-W01', 'America/Los_Angeles')).toBe('Mon, Jan 4');
  expect(weekStart('2026-W53', 'America/Los_Angeles')).toBe('Mon, Dec 28');
  expect(weekStart('nonsense', 'America/Los_Angeles')).toBe('');
});
