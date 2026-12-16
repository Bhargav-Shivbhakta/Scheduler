/** All instants are epoch milliseconds (UTC); all durations are whole minutes. */
export declare const MS_PER_MINUTE = 60000;
export declare const MS_PER_HOUR = 3600000;
export declare const MS_PER_DAY = 86400000;
/** One staffing tier: events up to `maxHeadcount` need `slots`; `null` means no upper bound. */
export interface Tier {
    readonly maxHeadcount: number | null;
    readonly slots: number;
}
/** Unit policy (`orgs/{o}/units/{u}/policies/current`). */
export interface UnitPolicy {
    readonly tiers: readonly Tier[];
    readonly weeklyClaimCap: number;
    readonly dailyShiftCap: number;
    readonly lockDays: number;
    readonly alertHours: readonly number[];
    readonly bufferMinutes: number;
    readonly roundToMinutes: number;
    readonly lateDropHours: number;
}
/** Organization policy (`orgs/{o}/policy/current`), counted per person across all units. */
export interface OrgPolicy {
    readonly softWeeklyMinutes: number;
    readonly hardWorkWeeklyMinutes: number;
    /** ISO weekday (1 = Monday ... 7 = Sunday) on which the workweek starts; default 1. */
    readonly workweekStartDay: number;
}
/** A booked slot as the worker's booking record stores it. */
export interface AssignmentView {
    readonly slotPath: string;
    readonly unitId: string;
    readonly eventId: string;
    readonly startsAt: number;
    readonly endsAt: number;
    readonly minutes: number;
    /** The buffer of the unit the assignment belongs to; absent means use the slot's unit buffer. */
    readonly bufferMinutes?: number;
}
/** A blocked time: one concrete interval, or a weekly pattern in the organization's time zone. */
export type BusyBlock = {
    readonly kind: 'once';
    readonly startsAt: number;
    readonly endsAt: number;
} | {
    readonly kind: 'weekly';
    /** ISO weekday: 1 = Monday ... 7 = Sunday, in the organization's time zone. */
    readonly isoWeekday: number;
    /** Minutes after local midnight; endMinute is exclusive and at most 1440. */
    readonly startMinute: number;
    readonly endMinute: number;
    /** Optional local date bounds (inclusive), `YYYY-MM-DD`. */
    readonly firstDate?: string;
    readonly lastDate?: string;
};
export interface ActiveHold {
    readonly slotPath: string;
    readonly until: number;
}
/** The worker's per-term booking record, as far as the rules need it. */
export interface BookingView {
    readonly assignments: readonly AssignmentView[];
    readonly busy: readonly BusyBlock[];
    readonly enrolledOfferingIds: readonly string[];
    readonly pendingSurveyCount: number;
    readonly activeHold: ActiveHold | null;
    readonly holdsToday: number;
    /** Local date (`YYYY-MM-DD`) that `holdsToday` was counted for; a stale key counts as 0. */
    readonly holdsDayKey: string | null;
}
export type EventStatus = 'scheduled' | 'locked' | 'changing' | 'cancelled' | 'completed';
export type SlotState = 'closed' | 'open' | 'assigned' | 'completed' | 'no_show' | 'cancelled';
export interface EventView {
    readonly startsAt: number;
    readonly endsAt: number;
    readonly status: EventStatus;
}
/** `holdBy` with `holdUntil: null` is a hold with no expiry (a pending over-cap request). */
export interface SlotView {
    readonly path: string;
    readonly state: SlotState;
    readonly offeringId: string;
    readonly startsAt: number;
    readonly endsAt: number;
    readonly creditMinutes: number;
    readonly holdBy: string | null;
    readonly holdUntil: number | null;
}
/** The worker's ledger for the event's week, all units combined. */
export interface WeekLedger {
    readonly allocatedMinutes: number;
    readonly workMinutes: number;
}
