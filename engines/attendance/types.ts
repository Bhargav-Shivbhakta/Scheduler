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
/** The close-out job marks a missing check-in this long after the event ends (legal T11-1 b). */
export const CLOSE_OUT_DELAY_MS = 15 * 60_000;
/** A host may confirm attendance until this long after the event ends (legal T11-1 a). */
export const CONFIRM_WINDOW_MS = 24 * 3_600_000;
/** A worker may contest a record for this long (legal T11-1 d). */
export const CONTEST_WINDOW_MS = 21 * 86_400_000;
/** An admin should decide a contest within this long (legal T11-1 d, B-11). */
export const DECISION_DUE_MS = 14 * 86_400_000;
export const MAX_PEOPLE_PER_CALL = 40;

export type CheckinStatus = 'pending' | 'present' | 'no_check_in';
export type CheckinMethod = 'code' | 'host' | 'correction';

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
}
