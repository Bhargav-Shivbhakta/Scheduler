import { type UnitPolicy } from './types';
export interface LockTime {
    readonly lockAt: number;
    readonly shortNotice: boolean;
}
/**
 * Work credit for one slot: event length plus the buffer before and after, rounded up to a
 * multiple of roundToMinutes. Whole minutes.
 */
export declare function creditMinutesFor(startsAt: number, endsAt: number, policy: Pick<UnitPolicy, 'bufferMinutes' | 'roundToMinutes'>): number;
/**
 * When an event locks (start minus lockDays) and whether it is short notice (that moment is now or
 * has already passed, lockAt <= now). Starts that are not in the future are rejected.
 */
export declare function lockTimeFor(startsAt: number, now: number, policy: Pick<UnitPolicy, 'lockDays'>): LockTime;
