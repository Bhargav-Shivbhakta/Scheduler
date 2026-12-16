import type { TrailDeps } from './ports';
import { type SnapshotItem } from './types';
/** Audit-visible field names of this engine: minutes, IDs and the fixed reason only. */
export declare const allowHoursField: (path: string) => boolean;
export interface AllocationTrail {
    readonly actorId: string;
    readonly action: string;
    readonly orgId: string;
    readonly personId: string;
    readonly target: string;
    readonly unitId: string;
    readonly weekKey: string;
    readonly allocatedMinutes: number;
    readonly previousMinutes: number;
    readonly reason: string;
    /** The approved slot (lower and restore only). */
    readonly slotPath?: string;
    /** The week's snapshot when this write opened the ledger (R-HRS-047). */
    readonly snapshot?: readonly SnapshotItem[];
}
/**
 * One audit entry and one `ledger.allocationChanged` event for an allocation change, in the
 * caller's transaction. They carry minutes, IDs and the fixed reason only (no free text).
 */
export declare function writeAllocationTrail(deps: TrailDeps, t: AllocationTrail): Promise<void>;
/** The audit entry of a first write that only snapshots allocations (work, no allocation change). */
export declare function writeSnapshotTrail(deps: TrailDeps, t: {
    readonly actorId: string;
    readonly orgId: string;
    readonly personId: string;
    readonly target: string;
    readonly weekKey: string;
    readonly snapshot: readonly SnapshotItem[];
}): Promise<void>;
export interface NoticeTrail {
    readonly actorId: string;
    /** `ledger.restoreSkipped` or `ledger.overSoftLimit`: also the type of the event. */
    readonly action: 'ledger.restoreSkipped' | 'ledger.overSoftLimit';
    readonly orgId: string;
    readonly personId: string;
    readonly target: string;
    readonly unitId: string;
    readonly weekKey: string;
    readonly slotPath?: string;
    readonly allocatedMinutes?: number;
}
/** An audit entry and an event telling the coordinator about a case that needs a person. */
export declare function writeNoticeTrail(deps: TrailDeps, t: NoticeTrail): Promise<void>;
