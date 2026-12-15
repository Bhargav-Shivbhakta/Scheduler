import { localParts } from './zone';
import { MS_PER_DAY } from './types';

/**
 * ISO week key `YYYY-Www` of the local date on which an instant falls in the organization's
 * time zone. An event counts in the week it starts. DST is handled by reading the local date.
 */
// @rule R-CLM-009
export function weekKeyFor(instant: number, timeZone: string): string {
  const { year, month, day } = localParts(instant, timeZone);
  const date = Date.UTC(year, month - 1, day);
  const weekday = new Date(date).getUTCDay() || 7;
  const thursday = date + (4 - weekday) * MS_PER_DAY;
  const isoYear = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(isoYear, 0, 1)) / (7 * MS_PER_DAY)) + 1;
  return `${String(isoYear).padStart(4, '0')}-W${String(week).padStart(2, '0')}`;
}
