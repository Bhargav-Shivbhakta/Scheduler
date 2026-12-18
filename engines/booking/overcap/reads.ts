import { recordRead } from '../../audit';
import type { Disclosure } from '../../audit';
import { HOURS_CATEGORY } from '../../hours';
import { requireRole } from '../../identity';
import type { Ctx } from '../../identity';
import type { ReadDeps, ReadResult } from '../admin-reads';
import { BookingError, invalidInput } from '../errors';
import { checkCtx } from '../guard';
import { parseRequestPath, parseUnitPath, requestsOf, unitPathOf } from '../paths';
import { asRecord, isId, nowMs } from '../validate';
import { parseRequest } from './docs';
import { refuseAudited } from './load';
import { isOpen } from './timing';
import { REQUEST_STATES } from './types';
import type { RequestDoc, RequestState } from './types';

export const REQUEST_PAGE_DEFAULT = 50;
export const REQUEST_PAGE_MAX = 100;

export interface RequestView extends RequestDoc {
  readonly id: string;
  /** The coordinator is the worker: someone else must decide (R-HRS-053). */
  readonly needsOtherCoordinator: boolean;
}

/** A request past its expiry reads as expired, whether or not the job has run yet (R-HRS-057). */
function view(id: string, doc: RequestDoc, viewer: string, now: number): RequestView {
  const lapsed = isOpen(doc) && now >= Date.parse(doc.expiresAt);
  return {
    ...doc,
    id,
    state: lapsed ? 'expired' : doc.state,
    needsOtherCoordinator: doc.personId === viewer,
  };
}

/** A coordinator in a trial organization reads on the tester's consent (L18-2). */
export interface ReadOptions {
  readonly trial?: boolean;
}

const disclosure = (ctx: Ctx, subjectIds: string[], self: boolean, trial = false): Disclosure =>
  self
    ? {
        subjectIds,
        recipient: ctx.pid,
        recipientKind: 'self',
        basis: 'own_record',
        purpose: 'inspection',
        categories: [HOURS_CATEGORY],
      }
    : {
        subjectIds,
        recipient: ctx.pid,
        recipientKind: trial ? 'trial_participant' : 'school_official',
        basis: trial ? 'trial_consent' : 'legitimate_educational_interest',
        purpose: 'review',
        categories: [HOURS_CATEGORY],
      };

/**
 * One request, read by the worker it is about (a `self` disclosure) or by a unit admin of its
 * unit (a `school_official` disclosure naming the worker). Nobody else has a read path: not hosts,
 * not other workers, not an organization admin, not the platform owner (R-PRV-031, R-HRS-032).
 * A refused call logs its own entry and is returned, not thrown, so the log commits.
 */
// @rule R-PRV-031
export async function getOverCapRequest(
  rawCtx: unknown,
  requestPath: string,
  deps: ReadDeps,
  opts: ReadOptions = {},
): Promise<ReadResult<RequestView>> {
  const ctx = checkCtx(rawCtx);
  const ref = parseRequestPath(requestPath);
  const raw = await deps.tx.get<unknown>(requestPath);
  if (raw === undefined)
    throw new BookingError('REQUEST_NOT_FOUND', 'This request does not exist.');
  const doc = parseRequest(raw);
  const self = ctx.pid === doc.personId;
  try {
    requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), self ? 'worker' : 'unit_admin');
  } catch (error) {
    return refuseAudited(deps, ctx, requestPath, error as Error & { code: string });
  }
  await recordRead(
    deps.auditTx,
    ctx,
    requestPath,
    disclosure(ctx, [doc.personId], self, opts.trial),
    deps,
  );
  return { ok: true, value: view(ref.id, doc, ctx.pid, nowMs(deps.now)) };
}

export interface RequestQuery {
  readonly state: RequestState;
  readonly afterId?: string;
  readonly limit?: number;
}

export interface RequestPage {
  readonly rows: readonly RequestView[];
  readonly nextAfter: string | null;
}

function checkQuery(q: unknown) {
  const r = asRecord(q) === undefined ? undefined : { ...(q as Record<string, unknown>) };
  const limit = r?.['limit'] ?? REQUEST_PAGE_DEFAULT;
  const after = r?.['afterId'];
  const ok =
    r !== undefined &&
    REQUEST_STATES.includes(r['state'] as RequestState) &&
    (after === undefined || isId(after)) &&
    typeof limit === 'number' &&
    Number.isSafeInteger(limit) &&
    limit >= 1 &&
    limit <= REQUEST_PAGE_MAX;
  if (!ok) throw invalidInput('The request query is not valid.');
  return { state: r['state'] as RequestState, limit, after: after as string | undefined };
}

/**
 * A unit admin lists one page of the unit's requests in one state, logged as a disclosure naming
 * every worker returned (R-HRS-035's list, R-PRV-031). Open requests past their expiry show as
 * expired. A refused call logs its own entry.
 */
// @rule R-PRV-031
export async function listOverCapRequests(
  rawCtx: unknown,
  unitPath: string,
  rawQuery: unknown,
  deps: ReadDeps,
  opts: ReadOptions = {},
): Promise<ReadResult<RequestPage>> {
  const ctx = checkCtx(rawCtx);
  const ref = parseUnitPath(unitPath);
  const q = checkQuery(rawQuery);
  try {
    requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  } catch (error) {
    return refuseAudited(deps, ctx, unitPath, error as Error & { code: string });
  }
  const page = await deps.tx.listPage<unknown>(requestsOf(unitPath), {
    where: { field: 'state', equals: q.state },
    limit: q.limit,
    ...(q.after === undefined ? {} : { afterId: q.after }),
  });
  const now = nowMs(deps.now);
  const rows = page.map((p) => view(p.id, parseRequest(p.data), ctx.pid, now));
  // The coordinator's own request is a self read, logged apart from the others (L18-13).
  const others = [...new Set(rows.filter((r) => r.personId !== ctx.pid).map((r) => r.personId))];
  if (others.length > 0)
    await recordRead(deps.auditTx, ctx, unitPath, disclosure(ctx, others, false, opts.trial), deps);
  if (rows.some((r) => r.personId === ctx.pid))
    await recordRead(deps.auditTx, ctx, unitPath, disclosure(ctx, [ctx.pid], true), deps);
  const last = rows[rows.length - 1];
  return { ok: true, value: { rows, nextAfter: rows.length === q.limit && last ? last.id : null } };
}
