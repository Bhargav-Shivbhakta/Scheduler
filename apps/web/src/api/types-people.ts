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
  readonly membershipPath: string;
  readonly personId: string;
  readonly displayName: string;
  readonly role: 'worker' | 'host' | 'unit_admin';
  readonly kind: 'term' | 'temporary';
  readonly startsAt: string;
  readonly endsAt: string | null;
  readonly active: boolean;
  readonly version: number;
  /** Shifts from tomorrow on that an early end would release: this department's count only (T2-018, L18-1). */
  readonly futureShifts?: number;
  /** Who set the access window: a role and a display name, never an email or an ID (T2-018). */
  readonly setBy?: {
    readonly role: 'unit_admin' | 'org_admin' | 'system';
    readonly displayName: string;
  };
  /** For a person removed by an import this term: the term to reinstate them in (T-58). */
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
  readonly startsAt: string;
  readonly endsAt: string;
  readonly state: 'draft' | 'locked' | 'frozen' | 'cancelled';
  readonly required: number;
  readonly filled: number;
}
/** The longest range `events.listUnit` answers, in days (T2-018). */
export const EVENTS_RANGE_DAYS = 120;
