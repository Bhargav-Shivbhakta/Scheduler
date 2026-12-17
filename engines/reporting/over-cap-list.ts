import { recordInvalid } from './errors';
import { checkCtx, roleError } from './guard';
import { nameOf } from './names';
import type { ReportScope } from './ports';
import { checkReportInput } from './report-common';
import type { ReportPage } from './report-common';
import { logRead, officialDisclosure, refuse } from './trail';
import type { ReadResult } from './trail';
import { HOURS_REPORT_CATEGORIES } from './types';
import { asRecord, instantOf, isId } from './validate';

export interface OverCapRow {
  readonly requestId: string;
  readonly personId: string;
  readonly displayName: string;
  /** Always `pending`: only requests the coordinator still has to decide are listed. */
  readonly status: 'pending';
  /** The ledger week of the slot, and when the request lapses (its date). */
  readonly weekKey: string;
  readonly expiresAt: string;
  /** The minutes asked for on the slot in THIS unit; no other unit's minutes, no total. */
  readonly requestedMinutes: number;
}

function rowOf(id: string, raw: unknown, displayName: string): OverCapRow {
  const d = asRecord(raw);
  const expires = instantOf(d?.['expiresAt']);
  const ok =
    d !== undefined &&
    isId(d['personId']) &&
    d['state'] === 'pending' &&
    typeof d['weekKey'] === 'string' &&
    /^\d{4}-W\d{2}$/.test(d['weekKey']) &&
    Number.isSafeInteger(d['requestedMinutes']) &&
    (d['requestedMinutes'] as number) >= 0 &&
    expires !== undefined;
  if (!ok) throw recordInvalid('request');
  return {
    requestId: id,
    personId: d['personId'] as string,
    displayName,
    status: 'pending',
    weekKey: d['weekKey'] as string,
    expiresAt: new Date(expires).toISOString(),
    requestedMinutes: d['requestedMinutes'] as number,
  };
}

/**
 * The coordinator's list of over-20 requests still waiting for a decision on slots in THIS unit,
 * which that coordinator already decides (T-60, R-RPT-019). It reads only this unit's request
 * documents. It never selects or filters on the cross-unit ledger or on any all-unit total, so it
 * cannot show that a worker has hours elsewhere (R13-8). The read is logged as a disclosure naming
 * the workers on the page, in the same transaction.
 */
// @rule R-RPT-019
export async function overCapList(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: { readonly notice: string },
): Promise<ReadResult<ReportPage<OverCapRow>>> {
  const ctx = checkCtx(rawCtx);
  const input = checkReportInput(rawInput);
  const target = `${input.unitPath}/reports/overCap`;
  const denied = roleError(ctx, input.unitPath, 'unit_admin');
  if (denied) return refuse(scope, ctx, target, HOURS_REPORT_CATEGORIES, denied);
  const listed = await scope.tx.listPage<unknown>(`${input.unitPath}/overcapRequests`, {
    where: { field: 'state', equals: 'pending' },
    limit: input.limit,
    ...(input.afterId === undefined ? {} : { afterId: input.afterId }),
  });
  const rows: OverCapRow[] = [];
  for (const r of listed) {
    const who = asRecord(r.data)?.['personId'];
    if (!isId(who)) throw recordInvalid('request');
    rows.push(rowOf(r.id, r.data, await nameOf(scope, ctx.orgId, who)));
  }
  const disclosure = officialDisclosure(
    ctx,
    rows.map((r) => r.personId),
    'review',
    HOURS_REPORT_CATEGORIES,
  );
  await logRead(scope, ctx, target, disclosure, { kind: 'overCap', period: 'pending' });
  const last = listed[listed.length - 1];
  const next = listed.length === input.limit && last ? last.id : null;
  return { ok: true, value: { notice: deps.notice, rows, next } };
}
