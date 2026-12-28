import { creditMinutesFor, lockTimeFor, requiredSlots } from '../rules';
import type { UnitPolicy } from '../rules';
import { viaRules } from './errors';
import { MS_PER_HOUR } from './types';
import { iso } from './validate';

export interface PlanInput {
  readonly headcount: number;
  readonly roomCount: number;
  readonly extra: number;
  readonly startsAt: number;
  readonly endsAt: number;
}

export interface Plan {
  readonly requiredSlots: number;
  readonly lockAtMs: number;
  readonly lockAt: string;
  readonly shortNotice: boolean;
  readonly creditMinutes: number;
}

/** Credit minutes for an event time; recomputed whenever the time or length changes. */
// @rule R-STF-013
export function creditFor(startsAt: number, endsAt: number, policy: UnitPolicy): number {
  return viaRules(() => creditMinutesFor(startsAt, endsAt, policy));
}

/** Every calculated field of an event, all from the Rules engine; a start in the past throws. */
export function planEvent(input: PlanInput, policy: UnitPolicy, nowMs: number): Plan {
  const slots = viaRules(() =>
    requiredSlots(input.headcount, input.roomCount, input.extra, policy),
  );
  const lock = viaRules(() => lockTimeFor(input.startsAt, nowMs, policy));
  return {
    requiredSlots: slots,
    lockAtMs: lock.lockAt,
    lockAt: iso(lock.lockAt),
    shortNotice: lock.shortNotice,
    creditMinutes: creditFor(input.startsAt, input.endsAt, policy),
  };
}

/**
 * Alert thresholds (hours before start) whose moment is no later than `nowMs`: they are marked
 * as sent so unfilled alerts fire only for thresholds still ahead when slots open.
 */
// @rule R-EXM-011
export function passedThresholds(
  startsAtMs: number,
  nowMs: number,
  alertHours: readonly number[],
): number[] {
  return alertHours.filter((h) => startsAtMs - h * MS_PER_HOUR <= nowMs);
}
