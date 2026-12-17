import { recordInvalid } from './errors';
import { roleError } from './guard';
import type { OverCapRequestRow, OverCapRequestSource } from './ports';
import { logRead, officialDisclosure, refuse } from './trail';
import { HOURS_REPORT_CATEGORIES } from './types';
import { asRecord, instantOf, isId, nowMs } from './validate';

/**
 * TODO(T-60): a local, strict read of the unit's request documents, until T2-008 merges. Its
 * builder binds `OverCapRequestSource` to `listOverCapRequests` and deletes this file. The shape
 * is the one in the T2-008 spec: `orgs/{o}/units/{u}/overcapRequests/{id}`.
 */
const STATES = ['awaiting_worker', 'pending', 'approved', 'declined', 'expired', 'withdrawn'];

function parse(unitPath: string, id: string, raw: unknown, now: number): OverCapRequestRow {
  const unitId = unitPath.split('/')[3];
  const d = asRecord(raw);
  const expires = instantOf(d?.['expiresAt']);
  const ok =
    isId(id) &&
    d !== undefined &&
    isId(d['personId']) &&
    d['unitId'] === unitId &&
    isId(d['eventId']) &&
    typeof d['slotPath'] === 'string' &&
    d['slotPath'].startsWith(`${unitPath}/`) &&
    typeof d['weekKey'] === 'string' &&
    /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(d['weekKey']) &&
    typeof d['requestedMinutes'] === 'number' &&
    Number.isSafeInteger(d['requestedMinutes']) &&
    d['requestedMinutes'] >= 0 &&
    typeof d['state'] === 'string' &&
    STATES.includes(d['state']) &&
    typeof d['workerConfirmed'] === 'boolean' &&
    expires !== undefined;
  if (!ok) throw recordInvalid('request');
  const open = d['state'] === 'pending';
  return {
    id,
    personId: d['personId'] as string,
    weekKey: d['weekKey'] as string,
    requestedMinutes: d['requestedMinutes'] as number,
    // A request past its expiry reads as expired, whether or not a job has run yet.
    state: open && now >= expires ? 'expired' : 'pending',
    expiresAt: new Date(expires).toISOString(),
  };
}

/** Reads only this unit's `overcapRequests`; never the ledger, other units or any total. */
export const localOverCapSource: OverCapRequestSource = {
  async list(ctx, unitPath, query, scope) {
    const target = `${unitPath}/reports/overCap`;
    const denied = roleError(ctx, unitPath, 'unit_admin');
    if (denied) return refuse(scope, ctx, target, HOURS_REPORT_CATEGORIES, denied);
    const listed = await scope.tx.listPage<unknown>(`${unitPath}/overcapRequests`, {
      where: { field: 'state', equals: query.state },
      limit: query.limit,
      ...(query.afterId === undefined ? {} : { afterId: query.afterId }),
    });
    const now = nowMs(scope.now);
    const rows = listed.map((r) => parse(unitPath, r.id, r.data, now));
    const people = rows.map((r) => r.personId);
    const disclosure = officialDisclosure(ctx, people, 'review', HOURS_REPORT_CATEGORIES);
    await logRead(scope, ctx, target, disclosure, { kind: 'overCap', period: 'pending' });
    const last = rows[rows.length - 1];
    return {
      ok: true,
      value: { rows, nextAfter: rows.length === query.limit && last ? last.id : null },
    };
  },
};
