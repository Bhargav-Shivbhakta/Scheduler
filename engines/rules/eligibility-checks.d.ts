import type { BookingView, EventView, OrgPolicy, SlotView, UnitPolicy, WeekLedger } from './types';
export type EligibilityReason = 'EVENT_CHANGING' | 'EVENT_NOT_LOCKED' | 'EVENT_STARTED' | 'SLOT_NOT_OPEN' | 'HOLD_BY_OTHER' | 'NOT_MEMBER' | 'ENROLLED_IN_OFFERING' | 'TIME_CONFLICT' | 'WEEKLY_CAP' | 'DAILY_CAP' | 'HOUR_CAP_HARD' | 'SURVEY_PENDING';
export interface EligibilityInput {
    readonly workerId: string;
    readonly isActiveMember: boolean;
    readonly booking: BookingView;
    readonly slot: SlotView;
    readonly event: EventView;
    readonly unitPolicy: UnitPolicy;
    readonly orgPolicy: OrgPolicy;
    readonly ledger: WeekLedger;
    readonly timeZone: string;
    readonly now: number;
    /** Platform ceiling for the org hour limits; default 1200 (decision T-20). */
    readonly hourCeilingMinutes?: number;
    /** The survey feature flag for the organization; with it off, surveys never block. */
    readonly surveysEnabled?: boolean;
    /** `approval` re-runs every check except the soft hour limit (coordinator approval). */
    readonly mode?: 'claim' | 'approval';
}
export type Check = (i: EligibilityInput) => EligibilityReason | null;
export declare const eventCheck: Check;
export declare const slotCheck: Check;
export declare const memberCheck: Check;
export declare const enrollmentCheck: Check;
export declare const conflictCheck: Check;
export declare const weeklyCapCheck: Check;
export declare const dailyCapCheck: Check;
export declare const hardHourCheck: Check;
export declare const surveyCheck: Check;
