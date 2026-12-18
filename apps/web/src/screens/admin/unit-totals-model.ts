import type { UnitTotal } from '../../api/types';
import { addDays, todayIn } from '../../api/week';
import { S } from '../../copy';
import { zonedToUtc } from '../../time';

/** A department with fewer ISAs than this in the period shows no count and no minutes (R-UX-100, L3C-9). */
export const MIN_ISAS = 3;

/** The two cells of a department's row: numbers, or "Fewer than 3" in both. */
// @rule R-UX-100
export function totalCells(u: UnitTotal): { readonly workers: string; readonly minutes: string } {
  return u.workers < MIN_ISAS
    ? { workers: S.admin.units.fewer, minutes: S.admin.units.fewer }
    : { workers: String(u.workers), minutes: String(u.scheduledMinutes) };
}

/** This month so far, in the organization's zone: its first day to today, as UTC instants (end exclusive). */
export function periodOf(now: number, tz: string) {
  const today = todayIn(now, tz);
  const first = `${today.slice(0, 7)}-01`;
  return {
    first,
    today,
    from: zonedToUtc(first, '00:00', tz),
    to: zonedToUtc(addDays(today, 1), '00:00', tz),
  };
}
