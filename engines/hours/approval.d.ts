import type { Ctx } from '../identity';
import type { HoursTx, TrailDeps } from './ports';
export interface ApprovalInput {
    readonly slotPath: string;
    /** Start of the slot (epoch ms) and its credit minutes. */
    readonly startsAt: number;
    readonly minutes: number;
    /** When the request expires (epoch ms); an approval at or after it is refused. */
    readonly requestExpiresAt: number;
}
/**
 * Why an approval is refused (returned, never thrown). `ALLOCATION_TOO_LOW` (R-HRS-050): this
 * unit's allocation is smaller than the reduction needed because the rest of the grading is
 * allocated in other units; Booking maps it to a message telling the coordinator to ask the
 * other unit's admin (a cross-unit approval is not in release 1).
 */
export type ApprovalRefusal = 'HOUR_CAP_HARD' | 'REQUEST_EXPIRED' | 'ALLOCATION_TOO_LOW';
export type ApprovalResult = {
    readonly ok: true;
    readonly weekKey: string;
    /** False when the slot was already in the ledger (a retry): nothing was written. */
    readonly changed: boolean;
    readonly allocatedMinutes: number;
    readonly reducedByMinutes: number;
} | {
    readonly ok: false;
    readonly reason: ApprovalRefusal;
};
/**
 * Flow 10: an approval lowers this unit's allocation for the week so that allocated plus work
 * (the slot included) stays within the soft limit, using Rules `decideOverCap`, and adds the
 * slot's work in the SAME write (two writes to one ledger in one transaction would replace each
 * other). The slot is recorded with the allocation it replaced (`priorMinutes`) and named in the
 * audit entry (R-HRS-049). It never raises an allocation. It refuses (returns `ok: false`) when the request has
 * expired, when work alone passes the hard limit, or when this unit's allocation is too small to
 * cover the reduction: other units' allocations are not this admin's to change.
 */
export declare function lowerAllocationForApproval(tx: HoursTx, ctx: Ctx, personPath: string, unitPath: string, input: ApprovalInput, deps: TrailDeps): Promise<ApprovalResult>;
