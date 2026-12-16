import type { UnitPolicy } from './types';
/**
 * Slots an event needs: the larger of the head-count tier and one per room, plus the extra
 * the host asked for. The host is never counted; extra can add slots, never remove them.
 */
export declare function requiredSlots(headcount: number, roomCount: number, extraRequested: number, policy: Pick<UnitPolicy, 'tiers'>): number;
