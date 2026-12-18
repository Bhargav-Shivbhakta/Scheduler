/** The people-side records of the coordinator screens: Needs attention, walk-ins, members and exams (T3-003). */

/** The health check that raised the item (T2-015): H-13 check-in not run, H-14 attendance still unconfirmed after a walk-in was not approved, H-15 a correction request past its decide-by date, H-16 over the weekly limit after a correction (information), H-17 an over-20 request that no longer matches its exam, H-18 exams with no professor linked. */
export type AttentionKind = 'H-13' | 'H-14' | 'H-15' | 'H-16' | 'H-17' | 'H-18';
export interface AttentionItem {
  /** `orgs/{org}/units/{unit}/attention/{checkId}_{targetHash}` */
  readonly itemPath: string;
  readonly kind: AttentionKind;
  readonly targetPath: string;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly status: 'open' | 'resolved';
  /** Display names and the exam, so the coordinator can tell what the item is about. */
  readonly examTitle: string | null;
  readonly examStartsAt: string | null;
  readonly displayName: string | null;
}
export interface WalkInRow {
  /** `orgs/{org}/units/{unit}/substitutions/{eventId}_{slotId}` (T2-016). */
  readonly subPath: string;
  readonly examTitle: string;
  readonly absentName: string;
  readonly walkInName: string;
  readonly recordedAt: string;
  readonly dueAt: string;
  readonly state: 'pending' | 'declined';
  /** Set when the walk-in could not be recorded as eligible; only Decline is offered. */
  readonly notEligible: boolean;
}
export const WALKIN_DECLINE_REASONS = [
  'decline_not_verified',
  'decline_not_eligible',
  'decline_other',
] as const;
export type WalkInDeclineReason = (typeof WALKIN_DECLINE_REASONS)[number];

export interface Member {
  /** `orgs/{org}/units/{unit}/memberships/{personId}` (T2-018). */
  readonly membershipPath: string;
  readonly personId: string;
  /** The person's name, or "ISA" and the end of an opaque id; never an email (L18-7). */
  readonly displayName: string;
  readonly role: 'worker' | 'host' | 'unit_admin';
  readonly kind: 'term' | 'temporary';
  readonly startsAt: string | null;
  /** Exclusive: the instant access stops (local midnight after the last day). */
  readonly endsAt: string | null;
  /** True while the worker window is open now. */
  readonly active: boolean;
  /** True when the window has ended and only the person's own records remain (R-ACC-038). */
  readonly recordsOnly: boolean;
  readonly version: number;
  /** This department's shifts after now: a count, never from another unit (L18-4). */
  readonly futureShifts: number;
  /** Who set the access window: an import or a coordinator and their display name, never an email or an ID. */
  readonly setBy: {
    readonly role: 'import' | 'coordinator';
    readonly displayName: string | null;
  } | null;
  /** For a person removed by an import this term: the term to reinstate them in (T-58). Mock only until the server sends it. */
  readonly removedInTerm?: string;
}
export interface AccessChanged {
  readonly membershipPath: string;
  readonly personId: string;
  readonly version: number;
  readonly startsAt: string;
  readonly endsAt: string;
}
export const EXTEND_REASONS = [
  'more_work',
  'term_extended',
  'dates_changed',
  'correction',
] as const;
export const END_EARLY_REASONS = ['dates_changed', 'no_longer_needed', 'correction'] as const;

/** One exam of the department (T2-018): its state and head counts, never a worker's name. */
export interface ExamRow {
  readonly eventPath: string;
  readonly title: string;
  readonly courseCode: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly state: 'draft' | 'locked' | 'frozen' | 'cancelled';
  readonly rooms: readonly string[];
  readonly requiredSlots: number;
  readonly filledSlots: number;
  /** The server's answer to "can this still change": draft or locked. */
  readonly canEdit: boolean;
}
/** The longest range `events.listUnit` answers, in days (T2-018). */
export const EVENTS_RANGE_DAYS = 120;
