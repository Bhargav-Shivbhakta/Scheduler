import type { UnitPolicy } from '../rules';
export interface PlanInput {
    readonly headcount: number;
    readonly roomCount: number;
    readonly extra: number;
    readonly startsAt: number;
    readonly endsAt: number;
}
export interface Plan {
    readonly requiredSlots: number;
    readonly lockAtMs: number;
    readonly lockAt: string;
    readonly shortNotice: boolean;
    readonly creditMinutes: number;
}
/** Credit minutes for an event time; recomputed whenever the time or length changes. */
export declare function creditFor(startsAt: number, endsAt: number, policy: UnitPolicy): number;
/** Every calculated field of an event, all from the Rules engine; a start in the past throws. */
export declare function planEvent(input: PlanInput, policy: UnitPolicy, nowMs: number): Plan;
/**
 * Alert thresholds (hours before start) whose moment is no later than `nowMs`: they are marked
 * as sent so unfilled alerts fire only for thresholds still ahead when slots open.
 */
export declare function passedThresholds(startsAtMs: number, nowMs: number, alertHours: readonly number[]): number[];
