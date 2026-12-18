import type { EligibilityReason } from './eligibility-checks';

/** An API error code, with the reason attached when the code is NOT_ELIGIBLE. */
export interface ApiError {
  readonly code:
    | 'SLOT_TAKEN'
    | 'EVENT_NOT_LOCKED'
    | 'EVENT_STARTED'
    | 'EVENT_CHANGING'
    | 'HOUR_CAP_HARD'
    | 'NOT_ELIGIBLE';
  readonly reason?: EligibilityReason;
}

const notEligible = (reason: EligibilityReason): ApiError => ({ code: 'NOT_ELIGIBLE', reason });

/** Flat engine reason to API error, exactly as decision T-17 (amended) lists. */
export const API_CODE_FOR_REASON: Readonly<Record<EligibilityReason, ApiError>> = {
  SLOT_NOT_OPEN: { code: 'SLOT_TAKEN' },
  EVENT_NOT_LOCKED: { code: 'EVENT_NOT_LOCKED' },
  NOT_MEMBER: notEligible('NOT_MEMBER'),
  ACCESS_NOT_STARTED: notEligible('ACCESS_NOT_STARTED'),
  ACCESS_ENDS: notEligible('ACCESS_ENDS'),
  EVENT_STARTED: { code: 'EVENT_STARTED' },
  EVENT_CHANGING: { code: 'EVENT_CHANGING' },
  TIME_CONFLICT: notEligible('TIME_CONFLICT'),
  WEEKLY_CAP: notEligible('WEEKLY_CAP'),
  DAILY_CAP: notEligible('DAILY_CAP'),
  HOUR_CAP_HARD: { code: 'HOUR_CAP_HARD' },
  SURVEY_PENDING: notEligible('SURVEY_PENDING'),
  HOLD_BY_OTHER: notEligible('HOLD_BY_OTHER'),
  ENROLLED_IN_OFFERING: notEligible('ENROLLED_IN_OFFERING'),
};
