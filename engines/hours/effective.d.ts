import type { HoursTx } from './ports';
import type { LedgerDoc, SnapshotItem } from './types';
/**
 * Every active unit's allocation for a week (R-HRS-046): for each of the person's memberships,
 * the stored allocation of the ledger, else that membership's default (a missing default fails
 * closed). A stored allocation of a unit the person no longer belongs to still counts. The
 * memberships are loaded on the server here; nothing depends on what the caller knows.
 */
export declare function effectiveAllocations(tx: HoursTx, orgId: string, pid: string, ledger: LedgerDoc): Promise<Record<string, number>>;
export declare const sumOf: (allocations: Readonly<Record<string, number>>) => number;
export declare const snapshotOf: (allocations: Readonly<Record<string, number>>) => SnapshotItem[];
export interface OpenedWeek {
    readonly doc: LedgerDoc;
    /** Present only when this call opened the week (version 0). */
    readonly snapshot: SnapshotItem[] | undefined;
}
/**
 * The first write to a week's ledger snapshots every active unit's allocation into
 * `allocatedByUnit`, so later default changes never alter a past week (R-HRS-047).
 */
export declare function openWeek(tx: HoursTx, orgId: string, pid: string, ledger: LedgerDoc): Promise<OpenedWeek>;
