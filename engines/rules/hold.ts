import type { Eligibility } from './eligibility';
import { MS_PER_HOUR, MS_PER_MINUTE } from './types';
import { count, flag, instant, record, text } from './validate';
import { localDateKey } from './zone';

export const HOLD_MINUTES = 2;
export const HOLD_WINDOW_HOURS = 72;
export const HOLD_MAX_PER_DAY = 3;

export type HoldRefusal =
  'NO_PENDING_SURVEY' | 'NOT_ELIGIBLE' | 'OUTSIDE_WINDOW' | 'ALREADY_HOLDING' | 'DAILY_LIMIT';

export interface HoldInput {
  readonly slotPath: string;
  readonly eventStartsAt: number;
  readonly pendingSurveyCount: number;
  readonly surveysEnabled?: boolean;
  /**
   * The caller's `checkEligibility` result for this slot, computed with the survey gate
   * ignored (surveysEnabled off). A hold is refused unless it is ok (decision T-19).
   */
  readonly eligibility: Eligibility;
  readonly activeHold: { readonly slotPath: string; readonly until: number } | null;
  readonly holdsToday: number;
  /** Local date `YYYY-MM-DD` that `holdsToday` was counted for; a stale key counts as 0. */
  readonly holdsDayKey: string | null;
  readonly timeZone: string;
  readonly now: number;
}

export type HoldDecision =
  | { readonly ok: true; readonly holdUntil: number; readonly existing: boolean }
  | { readonly ok: false; readonly code: 'HOLD_NOT_ALLOWED'; readonly reason: HoldRefusal };

function refuse(reason: HoldRefusal): HoldDecision {
  return { ok: false, code: 'HOLD_NOT_ALLOWED', reason };
}

function parseHold(raw: unknown): { slotPath: string; until: number } | null {
  if (raw === null) return null;
  const h = record('activeHold', raw);
  return {
    slotPath: text('hold slotPath', h['slotPath']),
    until: instant('hold until', h['until']),
  };
}

/**
 * Whether a worker with a pending survey may hold a slot for 2 minutes. A hold never lifts
 * the survey gate; it is refused when the caller's eligibility result is not ok. Holding the
 * same slot again returns the existing hold. Invalid input throws INVALID_INPUT.
 */
// @rule R-SRV-012, R-SRV-013, R-SRV-014, R-SRV-017
export function checkHold(input: HoldInput): HoldDecision {
  const r = record('input', input);
  const now = instant('now', r['now']);
  const live = parseHold(r['activeHold']);
  const slotPath = text('slotPath', r['slotPath']);
  const startsAt = instant('eventStartsAt', r['eventStartsAt']);
  const pending = count('pendingSurveyCount', r['pendingSurveyCount']);
  const holds = count('holdsToday', r['holdsToday']);
  const key = r['holdsDayKey'] === null ? null : text('holdsDayKey', r['holdsDayKey']);
  const today = localDateKey(now, r['timeZone'] as string);
  const enabled =
    r['surveysEnabled'] === undefined ? false : flag('surveysEnabled', r['surveysEnabled']);
  const eligible = record('eligibility', r['eligibility'])['ok'] === true;
  const active = live !== null && live.until > now ? live : null;
  if (active?.slotPath === slotPath) return { ok: true, holdUntil: active.until, existing: true };
  if (!enabled || pending <= 0) return refuse('NO_PENDING_SURVEY');
  if (!eligible) return refuse('NOT_ELIGIBLE');
  const untilStart = startsAt - now;
  if (untilStart <= 0 || untilStart > HOLD_WINDOW_HOURS * MS_PER_HOUR)
    return refuse('OUTSIDE_WINDOW');
  if (active !== null) return refuse('ALREADY_HOLDING');
  if ((key === today ? holds : 0) >= HOLD_MAX_PER_DAY) return refuse('DAILY_LIMIT');
  return { ok: true, holdUntil: now + HOLD_MINUTES * MS_PER_MINUTE, existing: false };
}
