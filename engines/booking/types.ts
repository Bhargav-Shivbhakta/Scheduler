import type { BusyBlock } from '../rules';
import type { PendingRef } from './overcap/types';

/** The seven slot states of the lifecycle (design pack, "Slot lifecycle"). */
export const SLOT_STATES = [
  'closed',
  'open',
  'assigned',
  'checked_in',
  'completed',
  'no_show',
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
  /** When a survey hold ends (UTC ISO), or null; an expired hold reads as open. */
  readonly holdUntil: string | null;
  /**
   * Set while an over-limit request holds the slot: only an opaque request ID, never a person or a
   * reason (R-PRV-031). The hold ends at `holdUntil`; a marker past it reads as open.
   */
  readonly heldRequestId?: string;
  readonly creditMinutes: number;
  /** Grows by one on every write Booking makes to this slot. */
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** `.../slots/{s}/private/assignment`: who holds or has held the slot. */
export interface AssignmentDoc {
  readonly assigneeId: string | null;
  readonly hostIds: readonly string[];
  readonly claimedAt: string | null;
  readonly holdBy: string | null;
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
] as const;
export type ReleaseReason = (typeof RELEASE_REASONS)[number];

export const BOOKING_CATEGORY = 'bookings';
export const MAX_ASSIGNMENTS = 200;
export const MAX_LIST = 500;
export const MAX_SLOTS_PER_EVENT = 40;
