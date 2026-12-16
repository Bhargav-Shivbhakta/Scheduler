import type { Ctx } from '../identity';
import type { CalendarDeps, CompleteDeps } from './ports';
import { type EventResult } from './types';
/**
 * The unit admin moves a locked event (start, end or rooms). Only the unit admin may do this
 * after the lock. The event goes to `changing` until Booking has rechecked its assignees.
 */
export declare function adminUpdateEvent(ctx: Ctx, eventPath: string, rawPatch: unknown, rawVersion: unknown, deps: CalendarDeps): Promise<EventResult>;
/** The unit admin cancels a locked event; Booking releases every assignment, then completes it. */
export declare function adminCancelEvent(ctx: Ctx, eventPath: string, rawReason: unknown, rawVersion: unknown, deps: CalendarDeps): Promise<EventResult>;
/**
 * Called by Booking when it has rechecked every assignee: `changing` becomes `locked` (or
 * `cancelled` for a cancellation). `version` is the version the change produced; a newer
 * change makes the call fail with VERSION_CONFLICT, so a late retry cannot undo it.
 */
export declare function completeChange(eventPath: string, version: number, deps: CompleteDeps): Promise<EventResult>;
export interface ChangingEvent {
    readonly path: string;
    readonly status: string;
    readonly changingSince: string | null;
}
/**
 * Events that have been `changing` for more than 10 minutes. Pure: the caller loads the events
 * and (in a later task) queues the alert.
 */
export declare function findStuckChanges(events: readonly ChangingEvent[], now: Date): ChangingEvent[];
