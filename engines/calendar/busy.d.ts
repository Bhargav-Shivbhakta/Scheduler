import type { Ctx } from '../identity';
import type { CalendarDeps } from './ports';
export declare const MAX_BUSY_BLOCKS = 200;
export interface BusyWarning {
    readonly slotPaths: readonly string[];
}
export interface BusyResult {
    readonly id: string;
    readonly path: string;
    /** Present when the block overlaps slots the worker already holds (R-CLM-023). */
    readonly warning: BusyWarning | null;
}
/**
 * A worker adds a blocked time to their own calendar. The block, the booking record's busy
 * list, the audit entry and the event are written in one transaction. A block that overlaps a
 * slot the worker already holds is still saved; the result lists those slots.
 */
export declare function addBusyBlock(ctx: Ctx, rawInput: unknown, deps: CalendarDeps): Promise<BusyResult>;
/** A worker removes one of their own blocked times; blocks from the roster stay (source `roster`). */
export declare function removeBusyBlock(ctx: Ctx, rawInput: unknown, deps: CalendarDeps): Promise<{
    id: string;
}>;
