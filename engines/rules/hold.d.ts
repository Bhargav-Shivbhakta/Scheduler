import type { Eligibility } from './eligibility';
export declare const HOLD_MINUTES = 2;
export declare const HOLD_WINDOW_HOURS = 72;
export declare const HOLD_MAX_PER_DAY = 3;
export type HoldRefusal = 'NO_PENDING_SURVEY' | 'NOT_ELIGIBLE' | 'OUTSIDE_WINDOW' | 'ALREADY_HOLDING' | 'DAILY_LIMIT';
export interface HoldInput {
    readonly slotPath: string;
    readonly eventStartsAt: number;
    readonly pendingSurveyCount: number;
    readonly surveysEnabled?: boolean;
    /**
     * The caller's `checkEligibility` result for this slot, computed with the survey gate
     * ignored (surveysEnabled off). A hold is refused unless it is ok (decision T-19).
     */
    readonly eligibility: Eligibility;
    readonly activeHold: {
        readonly slotPath: string;
        readonly until: number;
    } | null;
    readonly holdsToday: number;
    /** Local date `YYYY-MM-DD` that `holdsToday` was counted for; a stale key counts as 0. */
    readonly holdsDayKey: string | null;
    readonly timeZone: string;
    readonly now: number;
}
export type HoldDecision = {
    readonly ok: true;
    readonly holdUntil: number;
    readonly existing: boolean;
} | {
    readonly ok: false;
    readonly code: 'HOLD_NOT_ALLOWED';
    readonly reason: HoldRefusal;
};
/**
 * Whether a worker with a pending survey may hold a slot for 2 minutes. A hold never lifts
 * the survey gate; it is refused when the caller's eligibility result is not ok. Holding the
 * same slot again returns the existing hold. Invalid input throws INVALID_INPUT.
 */
export declare function checkHold(input: HoldInput): HoldDecision;
