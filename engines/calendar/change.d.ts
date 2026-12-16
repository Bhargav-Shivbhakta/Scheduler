import type { UnitPolicy } from '../rules';
import type { EventPatch } from './patch';
import type { CalendarDeps } from './ports';
import type { EventDoc, EventResult } from './types';
/** Why a cancellation is requested; fixed codes, never free text (T-25). */
export declare const CANCEL_REASONS: readonly ["schedule_change", "course_cancelled", "room_unavailable", "host_unavailable", "posted_in_error", "other"];
export declare function requireReason(v: unknown): string;
/** The version check every edit makes against the stored event (R-EXM-020). */
export declare function checkVersion(event: EventDoc, version: number): void;
/** Refuses an event that is already being changed or is finished. */
export declare function requireLockedAndSettled(event: EventDoc): void;
/** No host or admin may change or cancel an event that has started (T-28). */
export declare function requireNotStarted(event: EventDoc, now: Date): void;
/**
 * Flow 8, step 1: one transaction updates the event and its slot copies, sets the status to
 * `changing`, bumps the version and writes the audit entry and `event.changed` (or
 * `event.cancelling`). The Booking consumer rechecks assignees, then calls `completeChange`.
 */
export declare function startChange(deps: CalendarDeps, path: string, event: EventDoc, change: {
    patch: EventPatch | null;
    reason: string | null;
}, by: {
    actorId: string;
    policy: UnitPolicy;
}): Promise<EventResult>;
