import { validateBusyBlock } from '../rules';
import type { BusyBlock } from '../rules';
import type { Meeting } from './types';

/** The booking record's shape (Booking owns it; Import writes only the two imported fields). */
export interface BookingRecord {
  readonly assignments: readonly unknown[];
  readonly busyIntervals: readonly BusyBlock[];
  readonly enrolledOfferingIds: readonly string[];
  readonly pendingSurveyCount: number;
  readonly activeHold: unknown;
  readonly holdsDayKey: string | null;
  readonly holdsToday: number;
  readonly version: number;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** A weekly pattern in the T-17 shape, checked by the Rules engine's own validator. */
// @rule R-IMP-016
export function weekly(m: Meeting): BusyBlock {
  return validateBusyBlock({ kind: 'weekly', ...m });
}

/**
 * The record after an import: a new one, or the existing one with ONLY `busyIntervals` and
 * `enrolledOfferingIds` replaced. Assignments, holds, counts and survey state are kept as they
 * were, so a claim made at the same moment is never overwritten (R-IMP-015).
 */
// @rule R-IMP-015
export function withImported(
  existing: BookingRecord | undefined,
  busy: readonly BusyBlock[],
  enrolled: readonly string[],
  at: string,
): BookingRecord {
  const base: BookingRecord = existing ?? {
    assignments: [],
    busyIntervals: [],
    enrolledOfferingIds: [],
    pendingSurveyCount: 0,
    activeHold: null,
    holdsDayKey: null,
    holdsToday: 0,
    version: 0,
    updatedAt: at,
    updatedBy: 'system',
  };
  return {
    ...base,
    busyIntervals: busy,
    enrolledOfferingIds: [...enrolled].sort(),
    version: base.version + 1,
    updatedAt: at,
    updatedBy: 'system',
  };
}
