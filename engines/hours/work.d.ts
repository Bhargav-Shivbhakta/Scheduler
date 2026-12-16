import type { HoursTx, WorkDeps } from './ports';
export interface WorkResult {
    readonly weekKey: string;
    /** False when the call found the ledger already as asked (a retry) and wrote nothing. */
    readonly changed: boolean;
}
export interface MoveResult {
    readonly fromWeekKey: string;
    readonly toWeekKey: string;
    readonly changed: boolean;
}
/**
 * Adds one slot's work to the week the slot starts in (the organization's own week and time
 * zone, read here, never from the caller). Idempotent by `slotPath`: a slot already present with
 * the same unit and minutes changes nothing; the same slot with other values throws
 * LEDGER_CONFLICT instead of hiding the difference. The first write to a week snapshots every
 * unit's allocation and audits it (`deps.actorId` is the person acting). It does not check hour
 * limits (Rules does, in Booking) and cannot see the same slot in another week (use `moveWork`).
 */
export declare function addWork(tx: HoursTx, personPath: string, slotPath: string, unitId: string, startsAt: number, minutes: number, deps: WorkDeps): Promise<WorkResult>;
/**
 * Removes one slot's work from the week it started in. Idempotent: a slot that is not there
 * changes nothing, and no document is written. If an approval lowered the unit's allocation for
 * this slot, the allocation is restored in the same write (R-HRS-049) and audited.
 */
export declare function removeWork(tx: HoursTx, personPath: string, slotPath: string, startsAt: number, deps: WorkDeps): Promise<WorkResult>;
/**
 * Flow 10 name for releasing an approved slot: removes the slot's work and restores the unit's
 * allocation to its prior value, capped at the soft limit, in one write (R-HRS-049). Identical to
 * `removeWork`, which restores automatically, so Booking calls exactly one of them.
 */
export declare const restoreApprovalAllocation: typeof removeWork;
/**
 * Admin change of a slot: the entry leaves the week of `oldStartsAt` and joins the week of
 * `newStartsAt` with `newMinutes`, in the caller's transaction (one write when the week stays).
 * Leaving a week restores an approval-lowered allocation (R-HRS-049); a week opened by the move
 * is snapshotted. A retry that finds the entry already moved changes nothing; an entry found
 * nowhere throws WORK_NOT_FOUND, so hours are never lost (R-HRS-016 side).
 */
export declare function moveWork(tx: HoursTx, personPath: string, slotPath: string, oldStartsAt: number, newStartsAt: number, newMinutes: number, deps: WorkDeps): Promise<MoveResult>;
