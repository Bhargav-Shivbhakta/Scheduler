import type { HoursTx, WorkDeps } from './ports';
import { type LedgerDoc } from './types';
export interface Released {
    readonly doc: LedgerDoc;
    readonly restored?: {
        readonly unitId: string;
        readonly from: number;
        readonly to: number;
    };
    /** The unit whose restore was skipped because a unit admin changed its allocation. */
    readonly skipped?: {
        readonly unitId: string;
    };
}
/**
 * The ledger without the slot. If an over-limit approval lowered the unit's allocation for this
 * slot, the allocation goes up by that approval's own reduction, never past what it was before
 * the approval, never past the soft limit across all units (other units plus the work that
 * remains), and never below where it is now (R-HRS-049). A unit admin's `setAllocation` for the
 * unit-week at or after the approval means nothing is restored. What the limit keeps from the
 * restore is still owed (T-33): approvals made after this one have their prior value raised by
 * the whole reduction, and the shortfall is added to the latest remaining approval on the unit,
 * so the final allocation never depends on the order in which stacked approvals are released.
 */
export declare function releaseSlot(tx: HoursTx, at: {
    orgId: string;
    pid: string;
}, doc: LedgerDoc, slotPath: string, soft: number): Promise<Released>;
/** Audit entry and event for a restored allocation, or the notice that a restore was skipped. */
export declare function trailReleased(deps: WorkDeps, at: {
    orgId: string;
    pid: string;
    weekKey: string;
}, slotPath: string, released: Released): Promise<void>;
/** Writes `change(doc)` to the week, opening it with a snapshot when it is new (R-HRS-047). */
export declare function writeOpened(tx: HoursTx, at: {
    orgId: string;
    pid: string;
    weekKey: string;
}, ledger: LedgerDoc, change: (doc: LedgerDoc) => LedgerDoc, deps: WorkDeps): Promise<void>;
