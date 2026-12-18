import { addDays, todayIn } from '../../api/week';

/** Whole calendar days from today (in the organization's zone) to the access end date; DST days count as one day each. */
// @rule R-UX-088
export function daysLeft(endsAt: string, now: number, tz: string): number {
  const end = todayIn(Date.parse(endsAt), tz);
  const today = todayIn(now, tz);
  let n = 0;
  for (let d = today; d < end && n < 400; d = addDays(d, 1)) n += 1;
  return end < today ? -1 : n;
}

/** The access end date (`YYYY-MM-DD`) in the organization's zone, as the person sees it. */
export const endDateOf = (endsAt: string, tz: string): string => todayIn(Date.parse(endsAt), tz);
