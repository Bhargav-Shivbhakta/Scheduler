import { invalidInput } from './errors';
import { MS_PER_DAY } from './types';
import { localParts } from './zone';

/**
 * Workweek key `YYYY-Www` of the local date on which an instant falls in the organization's
 * time zone. With the default start day (1, Monday) this is the ISO week. For another start
 * day the local date is shifted so the workweek lines up with an ISO week, so keys stay
 * unique per workweek. An event counts in the week it starts. DST is handled by reading the
 * local date, not by adding 24-hour blocks.
 */
// @rule R-CLM-009, R-HRS-039, R-HRS-041
export function weekKeyFor(instant: number, timeZone: string, workweekStartDay = 1): string {
  if (!Number.isSafeInteger(workweekStartDay) || workweekStartDay < 1 || workweekStartDay > 7) {
    throw invalidInput('workweekStartDay must be 1 to 7.');
  }
  const { year, month, day } = localParts(instant, timeZone);
  const shift = (8 - workweekStartDay) % 7;
  const date = Date.UTC(year, month - 1, day + shift);
  const weekday = new Date(date).getUTCDay() || 7;
  const thursday = date + (4 - weekday) * MS_PER_DAY;
  const isoYear = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(isoYear, 0, 1)) / (7 * MS_PER_DAY)) + 1;
  return `${String(isoYear).padStart(4, '0')}-W${String(week).padStart(2, '0')}`;
}
