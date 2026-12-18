import type { BusyBlock } from '../rules';
import type { PendingRef } from './overcap/types';

/**
 * The eight slot states of the lifecycle (design pack, "Slot lifecycle"). `unconfirmed` (T2-016,
 * P-57, P-59): check-in did not run, or a walk-in substitute is waiting for a decision. The
 * minutes stay counted and nobody is recorded as missing.
 */
export const SLOT_STATES = [
  'closed',
  'open',
  'assigned',
  'checked_in',
  'completed',
  'no_show',
  'unconfirmed',
  'cancelled',
] as const;
export type SlotState = (typeof SLOT_STATES)[number];

/** `orgs/{o}/units/{u}/events/{e}/slots/{s}`: the part every unit member may read. */
export interface SlotDoc {
  readonly state: SlotState;
  readonly unitId: string;
  readonly eventId: string;
  readonly offeringId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly locationIds: readonly string[];
  /** True while any hold is live, so nobody sees an open slot that refuses them. No end time here. */
  readonly held: boolean;
  readonly creditMinutes: number;
  /** Grows by one on every write Booking makes to this slot. */
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
  /** Failed close-out attempts (Attendance sweep); absent until the first failure. */
  readonly closeOutAttempts?: number;
  /** True once the sweep gave up on this slot; the sweep query filters on it, so it is required. */
  readonly closeOutBlocked: boolean;
  /**
   * When check-in closes for this slot: `min(start + 10 min, end)`, or the extended close (P-56).
   * The close-out sweep filters on it, so it is required and parsed (checklist 24, R-CHK-040).
   */
  readonly checkInClosesAt: string;
}

/** `.../slots/{s}/private/assignment`: who holds or has held the slot. */
export interface AssignmentDoc {
  readonly assigneeId: string | null;
  readonly hostIds: readonly string[];
  readonly claimedAt: string | null;
}

/**
 * `.../slots/{s}/private/hold`, server-only: who holds a slot and until when, for every kind of
 * hold (an ordinary 2-minute hold or an over-limit request). Nothing a host can read says which.
 */
export interface SlotHoldDoc {
  readonly holderId: string;
  /** Epoch ms; a hold past it reads as no hold. */
  readonly until: number;
  /** The over-limit request that holds the slot, or null for an ordinary hold. */
  readonly requestId: string | null;
}

/** One claimed slot inside the booking record. Times are epoch ms (Rules `AssignmentView`). */
export interface BookedSlot {
  readonly slotPath: string;
  readonly unitId: string;
  readonly eventId: string;
  readonly startsAt: number;
  readonly endsAt: number;
  readonly minutes: number;
  /** The unit buffer in force when the slot was claimed (T-18). */
  readonly bufferMinutes: number;
  /** The event version this assignment was last checked against (admin change idempotency). */
  readonly eventVersion: number;
}

/** `orgs/{o}/people/{p}/booking/{termId}`: one per person and term, written only by Booking. */
export interface BookingDoc {
  readonly assignments: readonly BookedSlot[];
  readonly busyIntervals: readonly BusyBlock[];
  readonly enrolledOfferingIds: readonly string[];
  readonly pendingSurveyCount: number;
  readonly activeHold: { readonly slotPath: string; readonly until: number } | null;
  /** Requests that hold or awaited this person's slots; they count for caps and conflicts. */
  readonly pending: readonly PendingRef[];
  readonly holdsDayKey: string | null;
  readonly holdsToday: number;
  readonly version: number;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** `orgs/{o}/units/{u}/drops/{id}`: a worker's own drop. Admin releases never write one. */
export interface DropDoc {
  readonly eventId: string;
  readonly slotId: string;
  readonly personId: string;
  readonly unitId: string;
  readonly termId: string;
  readonly at: string;
  readonly late: boolean;
}

/** Fixed reason codes for a release (never free text, Legal T2-004 M4). */
export const RELEASE_REASONS = [
  'worker_drop',
  'event_moved',
  'event_cancelled',
  'hours_limit',
  'time_conflict',
  'roster_removal',
  'eligibility_lost',
  'access_ended',
] as const;
export type ReleaseReason = (typeof RELEASE_REASONS)[number];

export const BOOKING_CATEGORY = 'bookings';
export const MAX_ASSIGNMENTS = 200;
export const MAX_LIST = 500;
export const MAX_SLOTS_PER_EVENT = 40;
/** Slots one event may have when its check-in close is changed (R-CHK-031). */
export const MAX_ATTENDANCE_SLOTS = 100;
