import type { Ctx } from '../identity';
import type { HoursDeps, HoursListDeps } from './ports';
import { type LedgerDoc } from './types';
export interface OwnWeek extends LedgerDoc {
    readonly weekKey: string;
}
/**
 * A worker reads their own week: every unit's allocation, the work entries and the totals. A
 * missing ledger document is an empty week (version 0). The read is logged as a `self`
 * disclosure (purpose `inspection`, category `hours`) in the same transaction, and the data is
 * returned only after the log entry was accepted.
 */
export declare function readOwnWeek(ctx: Ctx, weekKey: string, deps: HoursDeps): Promise<OwnWeek>;
/** One worker as a unit admin sees them: this unit's numbers and one all-units flag. */
export interface UnitHoursRow {
    readonly personId: string;
    /** This unit's allocation for the week. */
    readonly allocatedMinutes: number;
    /** `set` when a unit admin or an approval set it; a membership default, even snapshotted, is `default`. */
    readonly allocationSource: 'set' | 'default';
    /** Work minutes of this unit's slots only. */
    readonly workMinutes: number;
    /** Whether allocated plus work across ALL units is over the soft limit (no breakdown). */
    readonly overSoftLimitAcrossUnits: boolean;
}
export interface UnitHours {
    readonly unitId: string;
    readonly weekKey: string;
    readonly rows: readonly UnitHoursRow[];
}
/**
 * A unit admin reads the active workers of their own unit for one week. Each row shows only this
 * unit's allocation and work and a single flag for the all-units total; other units' breakdowns
 * never appear. At most 500 memberships in the unit (more is refused, never cut off). The read is logged as a `school_official`
 * disclosure (purpose `review`, category `hours`) naming every person returned; a unit with no
 * active workers returns no rows and logs nothing, because no person's hours were read.
 */
export declare function readUnitHours(ctx: Ctx, unitPath: string, weekKey: string, deps: HoursListDeps): Promise<UnitHours>;
