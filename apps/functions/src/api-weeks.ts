import {
  DEFAULT_ORG_POLICY,
  addDays,
  isoWeekday,
  localDateKey,
  validateOrgPolicy,
  weekKeyFor,
  zonedToUtc,
} from '@scheduler/engine-rules';
import type { OrgPolicy } from '@scheduler/engine-rules';
import { BookingError } from '@scheduler/engine-booking';
import { rec, str } from './api-docs';
import type { Reader } from './api-docs';

/** The organization's own zone and hour policy, read in the transaction; nothing is defaulted. */
export async function orgPolicyOf(r: Reader, orgId: string) {
  const org = rec(await r.get<unknown>(`orgs/${orgId}`), 'organization');
  const profile = rec(await r.get<unknown>(`orgs/${orgId}/public/profile`), 'profile');
  const doc = rec(await r.get<unknown>(`orgs/${orgId}/policy/current`), 'policy');
  const ceiling = org['hourCeilingMinutes'] as number | undefined;
  const picked = Object.fromEntries(Object.keys(DEFAULT_ORG_POLICY).map((k) => [k, doc[k]]));
  const policy: OrgPolicy = validateOrgPolicy(picked, ceiling);
  return { timeZone: str(profile['timezone'], 'profile'), policy };
}

export interface WeekInfo {
  readonly weekKey: string;
  /** The org-local midnight that starts the week, as a UTC instant. */
  readonly weekStart: string;
  readonly weekEnd: string;
}

/**
 * Last week, this week and the next two, in the organization's zone and workweek (P-53). The
 * bounds are the local midnights as UTC instants, so a DST week is 167 or 169 hours long.
 */
// @rule R-API-004
export function fourWeeks(now: number, timeZone: string, startDay: number): WeekInfo[] {
  const today = localDateKey(now, timeZone);
  const back = (isoWeekday(today) - startDay + 7) % 7;
  const thisStart = addDays(today, -back);
  return [-7, 0, 7, 14].map((offset) => {
    const start = addDays(thisStart, offset);
    const at = zonedToUtc(start, 0, timeZone);
    return {
      weekKey: weekKeyFor(at, timeZone, startDay),
      weekStart: new Date(at).toISOString(),
      weekEnd: new Date(zonedToUtc(addDays(start, 7), 0, timeZone)).toISOString(),
    };
  });
}

/** The asked week must be one of the four; anything else, or a bad key, is INVALID_INPUT. */
export function pickWeek(weeks: readonly WeekInfo[], asked: unknown): WeekInfo | undefined {
  if (asked === undefined) return weeks[1];
  return weeks.find((w) => w.weekKey === asked);
}

export const refusedWeek = (): BookingError =>
  new BookingError('INVALID_INPUT', 'That week is not available.');
