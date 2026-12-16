import type { UnitPolicy } from '../rules';
import type { CalendarDeps, NewSlotState } from './ports';
import type { EventDoc } from './types';
export declare const SYSTEM_ACTOR = "system";
/** The event as it is once locked: status, time, version, and alert thresholds already passed. */
export declare function lockedCopy(e: EventDoc, now: Date, policy: UnitPolicy, bump: boolean): EventDoc;
/** Slot IDs of an event with `n` slots: s1..sn. */
export declare function slotIdsFor(n: number): string[];
/** True when the lock moment has come or the event is locked: the host may no longer edit. */
export declare function isLocked(e: Pick<EventDoc, 'status' | 'lockedAt' | 'lockAt'>, now: Date): boolean;
/** Writes the lock's audit entry and domain event (deterministic event ID, so a repeat fails). */
export declare function recordLock(deps: CalendarDeps, path: string, before: EventDoc, locked: EventDoc, actorId: string): Promise<void>;
/** Full-document trail for a changed event (`before` and `after` snapshots). */
export declare function changeTrail(action: string, path: string, actorId: string, before: EventDoc, after: EventDoc, reason?: string): {
    event: {
        type: string;
        payload: {
            path: string;
            unitId: string;
            version: number;
        };
    };
    reason?: string | undefined;
    actorId: string;
    action: string;
    target: string;
    category: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
};
/** Makes the event's slots exactly `n`, created in `state`, with the event's fields as template. */
export declare function syncSlots(deps: CalendarDeps, path: string, w: {
    event: EventDoc;
    n: number;
    previous: number;
    state: NewSlotState;
}): Promise<void>;
