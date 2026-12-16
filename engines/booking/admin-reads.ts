import { record, recordRead } from '../audit';
import type { AuditTx, Disclosure } from '../audit';
import { isIdentityError, requireRole } from '../identity';
import type { Ctx } from '../identity';
import { parseAssignment } from './docs';
import { invalidInput, recordInvalid } from './errors';
import { checkCtx } from './guard';
import { assignmentPathOf, parseEventPath, parseUnitPath, slotsOf, unitPathOf } from './paths';
import type { BookingTx } from './ports';
import { allowBookingField } from './trail';
import { BOOKING_CATEGORY } from './types';
import type { DropDoc } from './types';
import { asRecord, isId } from './validate';

export const DROP_PAGE_DEFAULT = 100;
export const DROP_PAGE_MAX = 200;

export interface ReadDeps {
  readonly tx: BookingTx;
  readonly auditTx: AuditTx;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface AssignmentRow {
  readonly slotPath: string;
  readonly assigneeId: string | null;
  readonly hostIds: readonly string[];
  readonly claimedAt: string | null;
  readonly holdBy: string | null;
}

export interface DropRow extends DropDoc {
  readonly id: string;
}

/** The disclosure of an unit admin reading these people's booking records. */
function disclosureFor(ctx: Ctx, people: Iterable<string>): Disclosure {
  return {
    subjectIds: [...new Set(people)],
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
    categories: [BOOKING_CATEGORY],
  };
}

/** Nothing read means nothing to disclose, so an empty result logs nothing (as Hours does). */
async function logRead(deps: ReadDeps, ctx: Ctx, target: string, people: string[]) {
  if (people.length === 0) return;
  await recordRead(deps.auditTx, ctx, target, disclosureFor(ctx, people), deps);
}

/** A refused read is returned (not thrown) so its audit entry commits; `unwrapRead` throws it. */
export type ReadResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };

/** Call AFTER the transaction has committed: the value, or the refusal. */
export function unwrapRead<T>(r: ReadResult<T>): T {
  if (!r.ok) throw r.error;
  return r.value;
}

/** A refused admin read writes its own audit entry (T-37, as refused audit `list` calls do). */
async function refuse(deps: ReadDeps, ctx: Ctx, target: string, error: unknown) {
  if (!isIdentityError(error) || (error.code !== 'NOT_AUTHORIZED' && error.code !== 'MFA_REQUIRED'))
    throw error;
  // A path in another organization is never copied into this one's log.
  const own = target.startsWith(`orgs/${ctx.orgId}/`);
  const at = own ? target : `orgs/${ctx.orgId}`;
  const entry = {
    actorId: ctx.pid,
    action: 'read.denied',
    target: at,
    categories: [BOOKING_CATEGORY],
  };
  await record(deps.auditTx, ctx.orgId, entry, { ...deps, allowField: allowBookingField });
  return { ok: false, error } as const;
}

/**
 * A unit admin reads who holds, hosts or has held each slot of one event. The only way an admin
 * sees assignments (R-SEC-053): the rules deny the direct read, and every call that returns
 * people is logged as a `school_official` disclosure naming each of them. A refused call
 * (not an admin of the unit) logs `read.denied` and returns the refusal.
 */
// @rule R-SEC-053
export async function readEventAssignments(
  rawCtx: unknown,
  eventPath: string,
  deps: ReadDeps,
): Promise<ReadResult<readonly AssignmentRow[]>> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  try {
    requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  } catch (error) {
    return refuse(deps, ctx, eventPath, error);
  }
  const slots = await deps.tx.list<unknown>(slotsOf(eventPath));
  const rows: AssignmentRow[] = [];
  for (const s of slots) {
    const slotPath = `${slotsOf(eventPath)}/${s.id}`;
    const a = parseAssignment(await deps.tx.get<unknown>(assignmentPathOf(slotPath)));
    const { assigneeId, hostIds, claimedAt, holdBy } = a;
    rows.push({ slotPath, assigneeId, hostIds, claimedAt, holdBy });
  }
  const people = rows.flatMap((r) => [r.assigneeId, r.holdBy, ...r.hostIds]);
  await logRead(
    deps,
    ctx,
    eventPath,
    people.filter((p): p is string => p !== null),
  );
  return { ok: true, value: rows };
}

function parseDrop(id: string, raw: unknown): DropRow {
  const d = asRecord(raw);
  const ok =
    d !== undefined &&
    [d['eventId'], d['slotId'], d['personId'], d['unitId'], d['termId']].every(isId) &&
    typeof d['at'] === 'string' &&
    typeof d['late'] === 'boolean';
  if (!ok) throw recordInvalid('drop');
  return { id, ...(d as unknown as DropDoc) };
}

export interface DropQuery {
  readonly termId: string;
  /** Continue after this drop ID (from a previous page's `nextAfter`). */
  readonly afterId?: string;
  readonly limit?: number;
}

export interface DropPage {
  readonly rows: readonly DropRow[];
  /** Pass as `afterId` for the next page; null on the last page. */
  readonly nextAfter: string | null;
}

function checkQuery(
  q: unknown,
): Required<Pick<DropQuery, 'termId' | 'limit'>> & { afterId?: string } {
  const r = asRecord(q);
  const limit = r?.['limit'] ?? DROP_PAGE_DEFAULT;
  const afterId = r?.['afterId'];
  const ok =
    r !== undefined &&
    isId(r['termId']) &&
    (afterId === undefined || isId(afterId)) &&
    typeof limit === 'number' &&
    Number.isSafeInteger(limit) &&
    limit >= 1 &&
    limit <= DROP_PAGE_MAX;
  if (!ok) throw invalidInput('The drop query is not valid.');
  return { termId: r['termId'] as string, limit, ...(afterId === undefined ? {} : { afterId }) };
}

/**
 * A unit admin reads one term's drop history, one page at a time (never an unbounded read),
 * logged like every other admin read (R-SEC-053). A refused call logs `read.denied`.
 */
// @rule R-SEC-053
export async function readUnitDrops(
  rawCtx: unknown,
  unitPath: string,
  rawQuery: DropQuery,
  deps: ReadDeps,
): Promise<ReadResult<DropPage>> {
  const ctx = checkCtx(rawCtx);
  const ref = parseUnitPath(unitPath);
  const q = checkQuery(rawQuery);
  try {
    requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  } catch (error) {
    return refuse(deps, ctx, unitPath, error);
  }
  const listed = await deps.tx.listPage<unknown>(`${unitPath}/drops`, {
    where: { field: 'termId', equals: q.termId },
    limit: q.limit,
    ...(q.afterId === undefined ? {} : { afterId: q.afterId }),
  });
  const rows = listed.map((d) => parseDrop(d.id, d.data));
  await logRead(
    deps,
    ctx,
    unitPath,
    rows.map((r) => r.personId),
  );
  const last = rows[rows.length - 1];
  return { ok: true, value: { rows, nextAfter: rows.length === q.limit && last ? last.id : null } };
}
