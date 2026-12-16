import type { Ctx } from '../identity';
import type { HoursDeps, HoursTx } from './ports';
export interface AllocationResult {
    readonly weekKey: string;
    readonly allocatedMinutes: number;
    /** The unit's allocation before this change (its membership default when none was stored). */
    readonly previousMinutes: number;
}
/** The caller must be a signed-in person of an organization (checked before any role). */
export declare function requireCtx(ctx: Ctx): void;
export declare function requireSameOrg(ctx: Ctx, orgId: string): void;
/** The allocation for one unit and week: what was set, or the membership default (R-HRS-011). */
export declare function allocationFor(tx: HoursTx, personPath: string, unitId: string, weekKey: string): Promise<number>;
/**
 * A unit admin sets one worker's allocation in their unit for one week: whole minutes, a fixed
 * reason code. A decrease is always allowed; an increase that would put allocated (all units)
 * plus work over the soft limit is refused, except a `correction`, which is allowed, flagged on
 * the ledger and reported (`ledger.overSoftLimit`). A past week changes only with a correction.
 * The worker must be an active worker of the unit. The first write to a week snapshots every
 * unit's allocation (R-HRS-047). The time of the change is kept so a later release of an approval
 * restores nothing over it (R-HRS-049). Audited with before (the default when none was set) and
 * after values; emits `ledger.allocationChanged`.
 */
export declare function setAllocation(ctx: Ctx, personPath: string, unitPath: string, weekKey: string, minutes: number, reason: string, deps: HoursDeps): Promise<AllocationResult>;
