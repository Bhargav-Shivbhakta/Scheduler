import type { EligibilityReason } from './eligibility-checks';
/** An API error code, with the reason attached when the code is NOT_ELIGIBLE. */
export interface ApiError {
    readonly code: 'SLOT_TAKEN' | 'EVENT_NOT_LOCKED' | 'EVENT_STARTED' | 'EVENT_CHANGING' | 'HOUR_CAP_HARD' | 'NOT_ELIGIBLE';
    readonly reason?: EligibilityReason;
}
/** Flat engine reason to API error, exactly as decision T-17 (amended) lists. */
export declare const API_CODE_FOR_REASON: Readonly<Record<EligibilityReason, ApiError>>;
