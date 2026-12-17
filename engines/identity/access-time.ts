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

export type RangeWhere = 'add' | 'extend' | 'endEarly' | 'reopen';

const RANGE_TEXT: Readonly<Record<RangeWhere, string>> = {
  add: 'Choose a start date between today and 90 days from now, and an end date on or after the start date.',
  extend: 'Choose an end date later than the current one.',
  endEarly: 'Choose an end date from today on, earlier than the current end date.',
  reopen: 'Choose an end date from today on.',
};

/** DATE_OUT_OF_RANGE with Legal's sentence for the place it is thrown (as-built review 4.2). */
export const outOfRange = (where: RangeWhere) =>
  accessError('DATE_OUT_OF_RANGE', RANGE_TEXT[where]);

/**
 * END_AFTER_TERM (P-68, Legal 4.2): the sentence depends on who it is for, and the error carries the
 * latest allowed date so the screen can show it. With no term for the dates there is no date.
 */
export function afterTerm(latest: string | null, kind: 'temporary' | 'term' = 'temporary') {
  if (latest === null)
    return accessError(
      'END_AFTER_TERM',
      "There's no term set up for these dates yet, so access can't be set. Ask your organization's administrator.",
    );
  const text =
    kind === 'temporary'
      ? `Access can't go past the last day of the term, ${latest}.`
      : `Access can't go past ${latest}, the latest date allowed for this term.`;
  return accessError('END_AFTER_TERM', text, { latest });
}

export { addDays };
