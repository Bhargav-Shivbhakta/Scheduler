import type { Ctx } from '../identity';
import type { TxScope } from '../booking';
import type { HoursListTx } from '../hours';
import type { ShiftFact } from './types';
import type { ReadResult } from './trail';

/**
 * The transaction scope of a report: Booking's scope (reads, the audit log, the clock) plus the
 * Hours view of the same transaction. A report never writes anything but audit entries.
 */
export interface ReportScope extends TxScope {
  readonly hoursTx: HoursListTx;
}

/** Events of a unit that start in a range, oldest first, one page at a time (a hint read). */
export type EventLister = (
  unitPath: string,
  range: { readonly fromMs: number; readonly toMs: number },
  afterId: string | undefined,
  limit: number,
) => Promise<{ readonly ids: readonly string[]; readonly next?: string }>;

export interface ShiftRange {
  readonly fromMs: number;
  readonly toMs: number;
}

export interface ShiftPage {
  readonly facts: readonly ShiftFact[];
  /** True when more shifts exist than `limit`; the report is then refused, never cut off. */
  readonly truncated: boolean;
}

/**
 * Where shifts come from. The composition root builds it from Booking's and Attendance's public
 * functions; Reporting never reads their stored documents. Only the unit's own shifts are ever
 * returned, even for a worker who also works in other units (R13-8).
 */
export interface ShiftSource {
  /** A unit admin's view of every worker's shifts that start in the range. */
  unitShifts(
    ctx: Ctx,
    unitPath: string,
    range: ShiftRange,
    scope: ReportScope,
    limit: number,
  ): Promise<ShiftPage>;
  /** A worker's own shifts in this unit that start in the range. */
  ownShifts(
    ctx: Ctx,
    unitPath: string,
    range: ShiftRange,
    scope: ReportScope,
    limit: number,
  ): Promise<ShiftPage>;
}

/** One over-20 request as the list needs it. A request past its expiry reads as `expired`. */
export interface OverCapRequestRow {
  readonly id: string;
  readonly personId: string;
  readonly weekKey: string;
  /** The minutes asked for on the slot in THIS unit. */
  readonly requestedMinutes: number;
  readonly state: 'pending' | 'expired';
  readonly expiresAt: string;
}

export interface OverCapRequestPage {
  readonly rows: readonly OverCapRequestRow[];
  /** Pass as `afterId` for the next page; null on the last page. */
  readonly nextAfter: string | null;
}

/**
 * Where over-20 requests come from, shaped like T2-008's `listOverCapRequests(ctx, unitPath,
 * query, deps)`: the source checks the unit-admin role, logs its own disclosure naming the
 * workers returned, and returns a refusal instead of throwing so its audit entry commits.
 * `apps/functions` binds this port to Booking's `listOverCapRequests` (rows mapped from
 * `RequestView`); Reporting reads no request document itself.
 */
export interface OverCapRequestSource {
  list(
    ctx: Ctx,
    unitPath: string,
    query: { readonly state: 'pending'; readonly afterId?: string; readonly limit: number },
    scope: ReportScope,
  ): Promise<ReadResult<OverCapRequestPage>>;
}
