import { MS_PER_HOUR, MS_PER_MINUTE, type ActiveHold } from './types';

export const HOLD_MINUTES = 2;
export const HOLD_WINDOW_HOURS = 72;
export const HOLD_MAX_PER_DAY = 3;

export type HoldRefusal =
  'NO_PENDING_SURVEY' | 'OUTSIDE_WINDOW' | 'ALREADY_HOLDING' | 'DAILY_LIMIT';

export interface HoldInput {
  readonly slotPath: string;
  readonly eventStartsAt: number;
  readonly pendingSurveyCount: number;
  readonly surveysEnabled: boolean;
  readonly activeHold: ActiveHold | null;
  readonly holdsToday: number;
  readonly now: number;
}

export type HoldDecision =
  | { readonly ok: true; readonly holdUntil: number; readonly existing: boolean }
  | { readonly ok: false; readonly code: 'HOLD_NOT_ALLOWED'; readonly reason: HoldRefusal };

function refuse(reason: HoldRefusal): HoldDecision {
  return { ok: false, code: 'HOLD_NOT_ALLOWED', reason };
}

/**
 * Whether a worker with a pending survey may hold a slot for 2 minutes. A hold never lifts
 * the survey gate; this only decides the hold itself. Holding the same slot again returns the
 * existing hold.
 */
// @rule R-SRV-012, R-SRV-013, R-SRV-014, R-SRV-017
export function checkHold(input: HoldInput): HoldDecision {
  const { activeHold: active, now } = input;
  const live = active !== null && active.until > now ? active : null;
  if (live?.slotPath === input.slotPath) return { ok: true, holdUntil: live.until, existing: true };
  if (!input.surveysEnabled || input.pendingSurveyCount <= 0) return refuse('NO_PENDING_SURVEY');
  const untilStart = input.eventStartsAt - now;
  if (untilStart <= 0 || untilStart > HOLD_WINDOW_HOURS * MS_PER_HOUR)
    return refuse('OUTSIDE_WINDOW');
  if (live !== null) return refuse('ALREADY_HOLDING');
  if (input.holdsToday >= HOLD_MAX_PER_DAY) return refuse('DAILY_LIMIT');
  return { ok: true, holdUntil: now + HOLD_MINUTES * MS_PER_MINUTE, existing: false };
}
