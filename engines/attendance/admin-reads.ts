import { record, recordRead } from '../audit';
import type { Disclosure } from '../audit';
import type { BookingTx, TxScope } from '../booking';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { parseCheckin } from './docs';
import { checkCtx } from './guard';
import { checkinsOf, parseEventPath, unitPathOf } from './paths';
import { allowAttendanceField } from './trail';
import { ATTENDANCE_CATEGORY } from './types';
import type { CheckinDoc } from './types';

export const READ_LIMIT = 100;
type Scope = Pick<TxScope, 'auditTx' | 'now' | 'newId'> & { tx: Pick<BookingTx, 'listPage'> };

/** What an admin sees of one check-in. No free text exists in the record. */
export type CheckinRow = Pick<
  CheckinDoc,
  | 'personId'
  | 'status'
  | 'method'
  | 'at'
  | 'hostConfirmedAt'
  | 'confirmedBy'
  | 'reasonCode'
  | 'firstCodeShownAt'
  | 'contest'
  | 'correction'
> & {
  /**
   * When the worker checked in after the start with their own code (P-55). Present only when the
   * caller asks for it (the unit admin's weekly summary, R-CHK-045); never in the plain read.
   */
  readonly afterStartAt?: string;
  /** Set when an approved walk-in covered this person who was absent: no in-app correction (M2). */
  readonly substitutedBy?: true;
};

export type ReadResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };

/** Call AFTER the transaction has committed: the value, or the refusal. */
export function unwrapRead<T>(r: ReadResult<T>): T {
  if (!r.ok) throw r.error;
  return r.value;
}

const disclosureFor = (ctx: Ctx, people: readonly string[]): Disclosure => ({
  subjectIds: [...new Set(people)],
  recipient: ctx.pid,
  recipientKind: 'school_official',
  basis: 'legitimate_educational_interest',
  purpose: 'review',
  categories: [ATTENDANCE_CATEGORY],
});

/** A refused read is returned, not thrown, so its audit entry commits (checklist 16). */
async function refuse(scope: Scope, ctx: Ctx, target: string, error: Error) {
  const own = target.startsWith(`orgs/${ctx.orgId}/`);
  const entry = {
    actorId: ctx.pid,
    action: 'read.denied',
    target: own ? target : `orgs/${ctx.orgId}`,
    categories: [ATTENDANCE_CATEGORY],
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowAttendanceField });
  return { ok: false, error } as const;
}

/**
 * A unit admin reads the check-ins of one event: the only way an admin sees them (T-41); the
 * rules deny the direct read. It lists who was marked present, how and by which host (so
 * patterns per host are visible, legal T11-3), and who has asked for a correction. Every call
 * that returns people is logged as a `school_official` disclosure naming each of them; a
 * refused call logs `read.denied` and returns the refusal. At most 100 records are read.
 */
// @rule R-CHK-018
export async function readEventCheckins(
  rawCtx: unknown,
  eventPath: string,
  scope: Scope,
  opts: { readonly afterStart?: boolean } = {},
): Promise<ReadResult<readonly CheckinRow[]>> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  try {
    requireRole(ctx, unitPathOf(ref), 'unit_admin');
  } catch (error) {
    return refuse(scope, ctx, eventPath, error as Error);
  }
  const listed = await scope.tx.listPage<unknown>(checkinsOf(unitPathOf(ref)), {
    where: { field: 'eventId', equals: ref.eventId },
    limit: READ_LIMIT,
  });
  const rows = listed
    .map((d) => parseCheckin(d.data))
    .map((d) => rowOf(d, opts.afterStart === true));
  if (rows.length > 0)
    await recordRead(
      scope.auditTx,
      ctx,
      eventPath,
      disclosureFor(
        ctx,
        rows.map((r) => r.personId),
      ),
      scope,
    );
  return { ok: true, value: rows };
}

export function rowOf(d: CheckinDoc, withAfterStart = false): CheckinRow {
  const {
    personId,
    status,
    method,
    at,
    hostConfirmedAt,
    confirmedBy,
    reasonCode,
    firstCodeShownAt,
    contest,
    correction,
  } = d;
  return {
    personId,
    status,
    method,
    at,
    hostConfirmedAt,
    confirmedBy,
    reasonCode,
    firstCodeShownAt,
    contest,
    correction,
    ...(d.substitutedBy === true ? { substitutedBy: true as const } : {}),
    // Only a check-in by the worker's own code counts: never Mark present or a correction (P-66).
    ...(withAfterStart && d.late === true && d.method === 'code' && d.at !== null
      ? { afterStartAt: d.at }
      : {}),
  };
}
