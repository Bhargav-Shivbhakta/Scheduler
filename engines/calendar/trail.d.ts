import type { EventDoc } from './types';
import type { TrailDeps } from './ports';
/** Retention categories this engine declares on its entries (R-PRV-028). */
export declare const EVENT_CATEGORY = "events";
export declare const BUSY_CATEGORY = "busyBlocks";
export declare const allowCalendarField: (path: string) => boolean;
/** The audit-visible fields of an event (no head counts of people, only the plan). */
export declare function snapshotOf(e: EventDoc): Record<string, unknown>;
export interface TrailWrite {
    readonly actorId: string;
    readonly action: string;
    readonly target: string;
    readonly category: string;
    readonly before?: Record<string, unknown>;
    readonly after?: Record<string, unknown>;
    readonly reason?: string;
    readonly subjectIds?: readonly string[];
    readonly event: {
        readonly type: string;
        readonly payload: Record<string, unknown>;
    };
    /** Deterministic ID of the domain event, so a repeat can never write it twice. */
    readonly eventId?: string;
}
/** One audit entry and one domain event, written in the caller's transaction (R-SEC-027). */
export declare function writeTrail(deps: TrailDeps, orgId: string, w: TrailWrite): Promise<void>;
