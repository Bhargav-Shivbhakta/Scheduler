import { expect, it } from 'vitest';
import type { UnitTotal } from '../../api/types';
import { periodOf, totalCells } from './unit-totals-model';

const unit = (workers: number): UnitTotal => ({
  unitId: 'u',
  name: 'Dept',
  workers,
  events: 1,
  slots: 1,
  scheduledMinutes: 900,
});

it('[R-UX-100] a department with fewer than 3 ISAs shows "Fewer than 3" in both cells and no minutes', () => {
  for (const n of [0, 1, 2])
    expect(totalCells(unit(n))).toEqual({ workers: 'Fewer than 3', minutes: 'Fewer than 3' });
});

it('[R-UX-100] a department with 3 or more ISAs shows its head count and minutes', () => {
  expect(totalCells(unit(3))).toEqual({ workers: '3', minutes: '900' });
  expect(totalCells(unit(40))).toEqual({ workers: '40', minutes: '900' });
});

it('[R-UX-087] the period is this month so far in the organization zone, not in UTC', () => {
  // 03:00 UTC on March 1 is still February 28 in Los Angeles.
  const p = periodOf(Date.parse('2027-03-01T03:00:00Z'), 'America/Los_Angeles');
  expect(p.first).toBe('2027-02-01');
  expect(p.today).toBe('2027-02-28');
  expect(p.from).toBe('2027-02-01T08:00:00.000Z');
  expect(p.to).toBe('2027-03-01T08:00:00.000Z');
});
