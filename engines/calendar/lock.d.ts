import type { CalendarDeps, EventQueryPort } from './ports';
export declare const MAX_LOCK_BATCH = 200;
/**
 * Locks one event if its lock time has come and it has not been locked: sets `lockedAt`, status
 * `locked`, opens its slots and writes its audit entry and event, all in one transaction. A
 * repeat or an overlapping run finds `lockedAt` set and does nothing.
 */
export declare function lockDue(eventPath: string, deps: CalendarDeps): Promise<{
    locked: boolean;
}>;
/** The paths the lock job should lock now (the job calls `lockDue` for each, one transaction each). */
export declare function listDueForLock(port: EventQueryPort, now: Date, limit?: number): Promise<string[]>;
