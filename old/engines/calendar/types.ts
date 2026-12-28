import type { BusyBlock, EventStatus } from '../rules';

/** `orgs/{o}/units/{u}/events/{e}`. Times are UTC ISO strings, durations whole minutes. */
export interface EventDoc {
  readonly offeringId: string;
  readonly unitId: string;
  readonly hostIds: readonly string[];
  readonly kind: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly locationIds: readonly string[];
  readonly inPerson: boolean;
  readonly headcount: number;
  readonly requestedExtraSlots: number;
  readonly requiredSlots: number;
  readonly creditMinutes: number;
  readonly shortNotice: boolean;
  readonly status: EventStatus;
  readonly lockAt: string;
  readonly lockedAt: string | null;
  /** Alert thresholds (hours before start) already passed or sent; the alert job skips them. */
  readonly alertsSent: readonly number[];
  /** When the current admin change began; null unless the status is `changing`. */
  readonly changingSince: string | null;
  /** True while the pending admin change is a cancellation. */
  readonly cancelling: boolean;
  readonly cancelReason: string | null;
  /** Slot IDs that were open when the current change began, so only newly open slots are re-offered. */
  readonly openBefore?: readonly string[];
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** The offering fields the calendar reads (written by the Import engine). */
export interface OfferingDoc {
  readonly hostIds: readonly string[];
  /** Weekly meeting times in the organization's zone; empty when the course has no fixed time. */
  readonly pattern: readonly { isoWeekday: number; startMinute: number; endMinute: number }[];
  readonly locationId: string | null;
  /** Head count (never names). */
  readonly enrollment: number;
}

/** `orgs/{o}/people/{p}/busyBlocks/{id}`. */
export interface BusyDoc {
  readonly source: 'roster' | 'self';
  readonly pattern: BusyBlock;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** What a changing function returns: the stored path and document. */
export interface EventResult {
  readonly path: string;
  readonly event: EventDoc;
}

export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
/** A host may correct a short-notice event for this long after it locked (R-EXM-012). */
export const CORRECTION_MINUTES = 15;
/** An event `changing` for longer than this is stuck (R-EXM-017). */
export const STUCK_MINUTES = 10;
