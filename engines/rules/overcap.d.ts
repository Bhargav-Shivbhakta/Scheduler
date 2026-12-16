export interface OverCapInput {
    readonly allocatedMinutes: number;
    readonly workMinutes: number;
    /** Credit of the slot being approved. */
    readonly slotMinutes: number;
    readonly softWeeklyMinutes: number;
    readonly hardWorkWeeklyMinutes: number;
    /** When the request expires (event start minus 24 hours) and the current time. */
    readonly requestExpiresAt: number;
    readonly now: number;
    /** Platform ceiling for the limits, read by the caller from the org record; default 1200. */
    readonly hourCeilingMinutes?: number;
}
export type OverCapDecision = {
    readonly ok: true;
    readonly newAllocatedMinutes: number;
    readonly reducedByMinutes: number;
} | {
    readonly ok: false;
    readonly reason: 'HOUR_CAP_HARD' | 'REQUEST_EXPIRED';
};
/**
 * The grading allocation to set for the week so allocated plus work (including the approved
 * slot) stays within the soft limit. Never raises the allocation. Limits are validated like an org
 * policy (ceiling, hard <= soft). Refuses when the request has expired, or when work alone
 * passes the hard limit, because no allocation could fix
 * that. Negative, fractional, missing or NaN numbers throw INVALID_INPUT.
 */
export declare function decideOverCap(input: OverCapInput): OverCapDecision;
