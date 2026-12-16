import type { EventDoc } from './types';
export declare const HOST_PATCH_KEYS: string[];
/** A change to a locked event may move it or its rooms, never its staffing (Booking owns that). */
export declare const CHANGE_PATCH_KEYS: string[];
export interface EventPatch {
    readonly kind?: string;
    readonly startsAt?: number;
    readonly endsAt?: number;
    readonly locationIds?: string[];
    readonly inPerson?: boolean;
    readonly extraSlots?: number;
}
/** Validates a patch: only the named keys, at least one, each value checked. */
export declare function parsePatch(raw: unknown, allowed: readonly string[]): EventPatch;
/** The start and end an event would have after the patch; the span must stay valid. */
export declare function mergedTimes(e: EventDoc, p: EventPatch): {
    startsAt: number;
    endsAt: number;
};
