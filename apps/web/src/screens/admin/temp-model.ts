import { S, fmt } from '../../copy';
import { lastDayOf } from '../../api/access-time';
import { addDays, todayIn } from '../../api/week';
import { formatDate, zonedToUtc } from '../../time';

/** The access end date (`YYYY-MM-DD`) in the organization's zone: the last day, not the exclusive end (P-68). */
export const endDateOf = lastDayOf;

/** Whole calendar days from today (in the organization's zone) to the last day of access; DST days count as one day each. */
// @rule R-UX-088
export function daysLeft(endsAt: string, now: number, tz: string): number {
  const end = endDateOf(endsAt, tz);
  const today = todayIn(now, tz);
  let n = 0;
  for (let d = today; d < end && n < 400; d = addDays(d, 1)) n += 1;
  return end < today ? -1 : n;
}

/** The last day of access as a short date, e.g. "May 21". */
export const lastDayText = (endsAt: string, tz: string): string =>
  formatDate(zonedToUtc(endDateOf(endsAt, tz), '12:00', tz), tz);

/** The confirmation before ending access early: one wording each for no shift, 1 shift and 2 or more (Legal L3C). */
// @rule R-UX-088
export function endEarlyText(name: string, date: string, shifts: number): string {
  const text =
    shifts === 0
      ? S.admin.temp.endEarlyConfirmNone
      : shifts === 1
        ? S.admin.temp.endEarlyConfirmOne
        : S.admin.temp.endEarlyConfirm;
  return fmt(text, { name, date, n: shifts });
}

/** "Ends in 1 day" or "Ends in {n} days". */
export const endsSoonText = (days: number): string =>
  days === 1 ? S.admin.temp.endsSoonOne : fmt(S.admin.temp.endsSoon, { n: days });
