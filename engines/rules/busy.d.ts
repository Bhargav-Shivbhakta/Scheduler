import { type BusyBlock } from './types';
export interface Interval {
    readonly startsAt: number;
    readonly endsAt: number;
}
export declare function overlaps(a: Interval, b: Interval): boolean;
/**
 * Whether the slot, widened by the paid buffer on both sides ([start - buffer, end + buffer],
 * decision T-18), overlaps any blocked time. Weekly patterns are expanded only for the local
 * dates the widened interval covers.
 */
export declare function overlapsBusy(slot: Interval, blocks: readonly BusyBlock[], timeZone: string, bufferMinutes: number): boolean;
