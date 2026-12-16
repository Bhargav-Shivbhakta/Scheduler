import type { HoursTx } from './ports';
import type { LedgerDoc } from './types';
/**
 * A membership must carry the `orgId` and `personId` the Identity engine writes (T-32), equal to
 * the organization and person it is read for. One that does not could not be found by the
 * lookup, so it is refused (MEMBERSHIP_INVALID) instead of being silently left out (R-HRS-051).
 */
export declare function requireMembershipIds(raw: unknown, orgId: string, pid: string): void;
/** The default of one membership document (see `defaultAllocation`). */
export declare function defaultOf(raw: unknown, orgId: string, pid: string): number;
/**
 * The worker's own default grading minutes in one unit (R-HRS-011). A missing membership throws
 * NOT_A_MEMBER; an inactive membership or one without the worker role has no allocation (0). An
 * active worker membership without a valid `defaultGradingMinutesPerWeek` throws
 * MEMBERSHIP_INVALID: the default is never invented.
 */
export declare function defaultAllocation(tx: HoursTx, orgId: string, unitId: string, pid: string): Promise<number>;
/** Explicit allocation for the unit in this week's ledger, else the membership default. */
export declare function allocationIn(tx: HoursTx, orgId: string, pid: string, unitId: string, ledger: LedgerDoc): Promise<number>;
/** The person must hold an active worker membership in the unit. */
export declare function requireWorkerMember(tx: HoursTx, orgId: string, unitId: string, pid: string): Promise<void>;
