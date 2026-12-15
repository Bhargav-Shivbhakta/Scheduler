export interface OverCapInput {
  readonly allocatedMinutes: number;
  readonly workMinutes: number;
  /** Credit of the slot being approved. */
  readonly slotMinutes: number;
  readonly softWeeklyMinutes: number;
  readonly hardWorkWeeklyMinutes: number;
}

export type OverCapDecision =
  | { readonly ok: true; readonly newAllocatedMinutes: number; readonly reducedByMinutes: number }
  | { readonly ok: false; readonly reason: 'HOUR_CAP_HARD' | 'WORK_EXCEEDS_SOFT_LIMIT' };

/**
 * The grading allocation to set for the week so allocated plus work (including the approved
 * slot) stays within the soft limit. Never raises the allocation. Refuses when work alone
 * passes the hard limit or the soft limit, because no allocation could fix that.
 */
export function decideOverCap(input: OverCapInput): OverCapDecision {
  const work = input.workMinutes + input.slotMinutes;
  if (work > input.hardWorkWeeklyMinutes) return { ok: false, reason: 'HOUR_CAP_HARD' };
  if (work > input.softWeeklyMinutes) return { ok: false, reason: 'WORK_EXCEEDS_SOFT_LIMIT' };
  const newAllocatedMinutes = Math.min(input.allocatedMinutes, input.softWeeklyMinutes - work);
  return {
    ok: true,
    newAllocatedMinutes,
    reducedByMinutes: input.allocatedMinutes - newAllocatedMinutes,
  };
}
