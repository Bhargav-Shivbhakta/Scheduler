import { checkCtx } from './guard';
import { nameOf } from './names';
import type { OverCapRequestSource, ReportScope } from './ports';
import { checkReportInput } from './report-common';
import type { ReportPage } from './report-common';
import type { ReadResult } from './trail';

export interface OverCapRow {
  readonly requestId: string;
  readonly personId: string;
  readonly displayName: string;
  /** `pending`, or `expired` once the request is past its expiry; never pending after it. */
  readonly status: 'pending' | 'expired';
  /** The ledger week of the slot, and when the request lapses (its date). */
  readonly weekKey: string;
  readonly expiresAt: string;
  /** The minutes asked for on the slot in THIS unit; no other unit's minutes, no total. */
  readonly requestedMinutes: number;
}

/**
 * The coordinator's list of over-20 requests still waiting for a decision on slots in THIS unit,
 * which that coordinator already decides (T-60, R-RPT-019). The requests come through the
 * `OverCapRequestSource` port, which reads only this unit's request documents and logs the
 * disclosure. The list never selects or filters on the cross-unit ledger or on any all-unit total,
 * so it cannot show that a worker has hours elsewhere (R13-8).
 */
// @rule R-RPT-019
export async function overCapList(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: { readonly notice: string; readonly source: OverCapRequestSource },
): Promise<ReadResult<ReportPage<OverCapRow>>> {
  const ctx = checkCtx(rawCtx);
  const input = checkReportInput(rawInput);
  const query = {
    state: 'pending' as const,
    limit: input.limit,
    ...(input.afterId === undefined ? {} : { afterId: input.afterId }),
  };
  const read = await deps.source.list(ctx, input.unitPath, query, scope);
  if (!read.ok) return read;
  const rows: OverCapRow[] = [];
  for (const r of read.value.rows)
    rows.push({
      requestId: r.id,
      personId: r.personId,
      displayName: await nameOf(scope, ctx.orgId, r.personId),
      status: r.state,
      weekKey: r.weekKey,
      expiresAt: r.expiresAt,
      requestedMinutes: r.requestedMinutes,
    });
  return { ok: true, value: { notice: deps.notice, rows, next: read.value.nextAfter } };
}
