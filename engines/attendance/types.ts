/** Retention category of every check-in record and its audit entries (legal T11-6). */
export const ATTENDANCE_CATEGORY = 'attendance';

/** Fixed reason codes for "mark present". Never an accommodation or health code (legal T11-3). */
export const CONFIRM_REASONS = [
  'device_problem',
  'code_not_working',
  'no_device',
  'other',
] as const;
export type ConfirmReason = (typeof CONFIRM_REASONS)[number];

/** Fixed reason codes for a worker's request for a correction (legal T11-1). */
export const CONTEST_REASONS = [
  'was_present',
  'host_did_not_confirm',
  'code_problem',
  'other',
] as const;
export type ContestReason = (typeof CONTEST_REASONS)[number];

/** Fixed reason codes for an admin's decision. */
export const CORRECTION_REASONS = ['host_statement', 'record_error', 'no_evidence'] as const;
export type CorrectionReason = (typeof CORRECTION_REASONS)[number];

/** `present` moves the worker back to checked in; `upheld` keeps the record as it is. */
export const CORRECTION_OUTCOMES = ['present', 'upheld'] as const;
export type CorrectionOutcome = (typeof CORRECTION_OUTCOMES)[number];

export const CODE_WINDOW_MS = 60_000;
export const CODE_GRACE_MS = 10_000;
export const CODE_DIGITS = 6;
export const CHECKIN_ATTEMPTS = 5;
export const CHECKIN_ATTEMPT_WINDOW_MS = 60_000;
/** Check-in opens this many minutes before the start (P-56, R-CHK-030). */
export const CHECKIN_OPEN_BEFORE_MIN = 15;
/** Check-in closes this many minutes after the start, never past the end (P-56). */
export const CHECKIN_CLOSE_AFTER_MIN = 10;
/** The one extension adds this many minutes after the start-plus-10 close, never past the end. */
export const CHECKIN_EXTENSION_MIN = 10;
export const MINUTE_MS = 60_000;
/** A host may undo "Mark present" for this long by server time, plus a grace for the network (P-54). */
export const UNDO_WINDOW_MS = 10_000;
export const UNDO_GRACE_MS = 2_000;
/** The worker's "marked present" notice is held this long so an undo can cancel it (R-NOT-048). */
export const NOTICE_DELAY_MS = 15_000;
/** A walk-in substitution waits this long for the coordinator before it expires (P-59). */
export const SUBSTITUTION_TTL_MS = 24 * 3_600_000;
export const MAX_WALK_IN_SEARCHES = 10;
export const MAX_WALK_IN_CANDIDATES = 5;
/** A host may confirm attendance until this long after the event ends (legal T11-1 a). */
export const CONFIRM_WINDOW_MS = 24 * 3_600_000;
/** A worker may contest a record for this long (legal T11-1 d). */
export const CONTEST_WINDOW_MS = 21 * 86_400_000;
/** An admin should decide a contest within this long (legal T11-1 d, B-11). */
export const DECISION_DUE_MS = 14 * 86_400_000;
export const MAX_PEOPLE_PER_CALL = 40;

/**
 * `not_run`: check-in did not run, nobody is recorded as missing (P-57). `substitute_pending` and
 * `substituted`: a walk-in is waiting for a decision, or covered this worker (P-59).
 */
export type CheckinStatus =
  'pending' | 'present' | 'no_check_in' | 'not_run' | 'substitute_pending' | 'substituted';
/** `admin_confirm`: a coordinator confirmed a not-run event; `substitute`: an approved walk-in. */
export type CheckinMethod = 'code' | 'host' | 'correction' | 'admin_confirm' | 'substitute';

/** What a "Mark present" changed, kept so the same host can undo it for 10 s (P-54). */
export interface ConfirmationDoc {
  readonly id: string;
  readonly at: string;
  /** The slot state before the confirmation; the undo returns the slot there (or past the close). */
  readonly priorSlotState: 'assigned' | 'no_show' | 'unconfirmed';
  /** The record before the confirmation, or null when there was none. */
  readonly prior: CheckinDoc | null;
}

/** A worker's one request to correct a record that says they checked in after the start (L16-3). */
export interface LateContestDoc {
  readonly at: string;
  readonly reasonCode: 'arrived_before_start' | 'other';
  /** Set when a coordinator decided: `upheld` clears `late` (the worker is right), `rejected` keeps it. */
  readonly outcome: 'upheld' | 'rejected' | null;
  readonly decidedBy: string | null;
  /** The coordinator decides by this time; later it is escalated and the worker is told (M3). */
  readonly decideBy: string;
}
export const LATE_CONTEST_REASONS = ['arrived_before_start', 'other'] as const;
export const LATE_OUTCOMES = ['upheld', 'rejected'] as const;
/** A worker may ask once for a record that says they came after the start, for this long (L16-3). */
export const LATE_CONTEST_WINDOW_MS = 21 * 86_400_000;
/** A late-mark request is decided within 7 days; reminders and escalation follow the no-show contest. */
export const LATE_DECIDE_MS = 7 * 86_400_000;

export interface ContestDoc {
  readonly at: string;
  readonly reasonCode: ContestReason;
  readonly decideBy: string;
}

export interface CorrectionDoc {
  readonly at: string;
  /** `moot`: a host confirmed attendance while a request was open (T-44). */
  readonly outcome: CorrectionOutcome | 'moot';
  readonly reasonCode: CorrectionReason | 'host_confirmed';
  readonly decidedBy: string;
}

/**
 * `orgs/{o}/units/{u}/checkins/{e}_{p}`. Holds no location, address, device or image data and
 * never a code (legal T11-5). `pending` means a host has been shown the worker's code and
 * nothing more; `firstCodeShownAt` is kept so lateness never counts a host's delay (B-9).
 */
export interface CheckinDoc {
  readonly eventId: string;
  readonly personId: string;
  readonly unitId: string;
  readonly hostIds: readonly string[];
  readonly status: CheckinStatus;
  readonly method: CheckinMethod | null;
  readonly at: string | null;
  readonly hostConfirmedAt: string | null;
  readonly confirmedBy: string | null;
  readonly reasonCode: ConfirmReason | null;
  readonly firstCodeShownAt: string | null;
  readonly contest: ContestDoc | null;
  readonly correction: CorrectionDoc | null;
  readonly updatedAt: string;
  readonly updatedBy: 'system';
  /**
   * True when a worker's own code check-in came after the start (P-55, R-CHK-035); `null` for a
   * host, correction or substitute record. A record only: no engine reads it for any decision.
   */
  readonly late?: boolean | null;
  readonly lateCleared?: true;
  readonly lateContest?: LateContestDoc;
  readonly confirmation?: ConfirmationDoc;
  /** Set on the original's record when an approved walk-in covered them and they were absent. */
  readonly substitutedBy?: true;
}
