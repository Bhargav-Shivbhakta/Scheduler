import { count, instant, record } from './validate';

export interface OverCapInput {
  readonly allocatedMinutes: number;
  readonly workMinutes: number;
  /** Credit of the slot being approved. */
  readonly slotMinutes: number;
  readonly softWeeklyMinutes: number;
  readonly hardWorkWeeklyMinutes: number;
  /** When the request expires (event start minus 24 hours) and the current time. */
  readonly requestExpiresAt: number;
  readonly now: number;
}

export type OverCapDecision =
  | { readonly ok: true; readonly newAllocatedMinutes: number; readonly reducedByMinutes: number }
  | {
      readonly ok: false;
      readonly reason: 'HOUR_CAP_HARD' | 'WORK_EXCEEDS_SOFT_LIMIT' | 'REQUEST_EXPIRED';
    };

/**
 * The grading allocation to set for the week so allocated plus work (including the approved
 * slot) stays within the soft limit. Never raises the allocation. Refuses when the request has
 * expired, or when work alone passes the hard or soft limit, because no allocation could fix
 * that. Negative, fractional, missing or NaN numbers throw INVALID_INPUT.
 */
// @rule R-HRS-027
export function decideOverCap(input: OverCapInput): OverCapDecision {
  const r = record('input', input);
  const allocated = count('allocatedMinutes', r['allocatedMinutes']);
  const work = count('workMinutes', r['workMinutes']) + count('slotMinutes', r['slotMinutes']);
  const soft = count('softWeeklyMinutes', r['softWeeklyMinutes']);
  const hard = count('hardWorkWeeklyMinutes', r['hardWorkWeeklyMinutes']);
  const expires = instant('requestExpiresAt', r['requestExpiresAt']);
  if (instant('now', r['now']) >= expires) return { ok: false, reason: 'REQUEST_EXPIRED' };
  if (work > hard) return { ok: false, reason: 'HOUR_CAP_HARD' };
  if (work > soft) return { ok: false, reason: 'WORK_EXCEEDS_SOFT_LIMIT' };
  const newAllocatedMinutes = Math.min(allocated, soft - work);
  return { ok: true, newAllocatedMinutes, reducedByMinutes: allocated - newAllocatedMinutes };
}
