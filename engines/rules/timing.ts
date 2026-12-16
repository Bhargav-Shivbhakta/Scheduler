import { invalidInput } from './errors';
import { MS_PER_DAY, MS_PER_MINUTE, type UnitPolicy } from './types';

export interface LockTime {
  readonly lockAt: number;
  readonly shortNotice: boolean;
}

/**
 * Work credit for one slot: event length plus the buffer before and after, rounded up to a
 * multiple of roundToMinutes. Whole minutes.
 */
// @rule R-STF-011, R-STF-012, R-STF-015, R-STF-016
export function creditMinutesFor(
  startsAt: number,
  endsAt: number,
  policy: Pick<UnitPolicy, 'bufferMinutes' | 'roundToMinutes'>,
): number {
  const ms = endsAt - startsAt;
  if (
    !Number.isSafeInteger(startsAt) ||
    !Number.isSafeInteger(endsAt) ||
    ms <= 0 ||
    ms % MS_PER_MINUTE !== 0
  ) {
    throw invalidInput('An event must end after it starts and last a whole number of minutes.');
  }
  const total = ms / MS_PER_MINUTE + 2 * policy.bufferMinutes;
  return Math.ceil(total / policy.roundToMinutes) * policy.roundToMinutes;
}

/**
 * When an event locks (start minus lockDays) and whether it is short notice (that moment is now or
 * has already passed, lockAt <= now). Starts that are not in the future are rejected.
 */
// @rule R-EXM-002, R-EXM-009, R-EXM-013
export function lockTimeFor(
  startsAt: number,
  now: number,
  policy: Pick<UnitPolicy, 'lockDays'>,
): LockTime {
  if (!Number.isSafeInteger(startsAt) || !Number.isSafeInteger(now)) {
    throw invalidInput('The start time is not a valid instant.');
  }
  if (startsAt <= now) throw invalidInput('This event starts in the past.');
  const lockAt = startsAt - policy.lockDays * MS_PER_DAY;
  return { lockAt, shortNotice: lockAt <= now };
}
