import { addDays, localDateKey, zonedToUtc } from './access-zone';
import { invalidInput, accessError } from './errors';
import { orgPath } from './paths';
import type { IdentityDeps } from './ports';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date `YYYY-MM-DD`; anything else is INVALID_INPUT. */
export function requireDate(value: unknown, what: string): string {
  const ok =
    typeof value === 'string' &&
    DATE.test(value) &&
    new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
  if (!ok) throw invalidInput(`The ${what} is not a valid date.`);
  return value;
}

/** The organization's IANA zone from its public profile; never defaulted (checklist 2). */
export async function orgZone(deps: IdentityDeps, orgId: string): Promise<string> {
  const profile = await deps.tx.get<{ timezone?: unknown }>(`${orgPath(orgId)}/public/profile`);
  const zone = profile?.timezone;
  if (typeof zone !== 'string' || zone === '')
    throw invalidInput('The organization time zone is not set.');
  localDateKey(0, zone); // throws INVALID_INPUT for an unknown zone
  return zone;
}

/** Today's date in the organization's zone, never the device's. */
export const todayIn = (nowMs: number, zone: string): string => localDateKey(nowMs, zone);

/** 00:00 org time on a date, as an ISO instant. */
export const startOfDay = (date: string, zone: string): string =>
  new Date(zonedToUtc(date, 0, zone)).toISOString();

/**
 * The exclusive end of access that lasts through `endsOn`: 00:00 org time on the next day.
 * Worked out with IANA rules, so the 23-hour and 25-hour days are right.
 */
export const endExclusive = (endsOn: string, zone: string): string =>
  new Date(zonedToUtc(endsOn, 1440, zone)).toISOString();

/** The last day of access of an exclusive end (the date of the last millisecond). */
export const lastDayOf = (endsAt: string, zone: string): string =>
  localDateKey(Date.parse(endsAt) - 1, zone);

/** DATE_OUT_OF_RANGE with the one sentence the app shows (Legal 6.2). */
export const outOfRange = () =>
  accessError(
    'DATE_OUT_OF_RANGE',
    'Choose a start date within 90 days and an end date on or after it.',
  );

/** END_AFTER_TERM (P-68): a temporary worker's access never outlasts the current term. */
export const afterTerm = () =>
  accessError('END_AFTER_TERM', "Access can't last past the last day of the term.");

export { addDays };
