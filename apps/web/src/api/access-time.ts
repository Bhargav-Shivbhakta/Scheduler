import { zonedToUtc } from '../time';
import { addDays, todayIn } from './week';

/**
 * An access end as the server stores it: exclusive, the local midnight that starts the day after
 * the last day of access, in the organization's zone (`engines/identity/access-time.ts`).
 */
export const endExclusive = (endsOn: string, tz: string): string =>
  zonedToUtc(addDays(endsOn, 1), '00:00', tz);

/** The last day of access of an exclusive end: the date of its last millisecond, as the server's `lastDayOf`. */
export const lastDayOf = (endsAt: string, tz: string): string =>
  todayIn(Date.parse(endsAt) - 1, tz);
