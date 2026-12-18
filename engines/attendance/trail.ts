import { emit, record } from '../audit';
import type { AuditTx } from '../audit';
import { ATTENDANCE_CATEGORY } from './types';

/**
 * The only fields an attendance audit entry or event may carry: paths, IDs, states and fixed
 * codes. Never a code, a key, a place, an address or free text (checklist 17, 18; legal T11-5).
 */
const FIELDS: ReadonlySet<string> = new Set([
  'personId',
  'path',
  'eventPath',
  'status',
  'method',
  'outcome',
  'decideBy',
  'confirmUntil',
  'contestUntil',
  'state',
  'slotPath',
  'closesAt',
  'confirmationId',
  'confirmedAt',
  'originalAbsent',
  'walkInId',
  'walkInPersonId',
  'originalId',
  'queryLength',
  'count',
  'refusal',
  'expiresAt',
  'offeringPath',
  'termId',
  'reasonCode',
]);
export const allowAttendanceField = (path: string): boolean => FIELDS.has(path);

export interface TrailDeps {
  readonly auditTx: AuditTx;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface TrailWrite {
  readonly actorId: string;
  readonly action: string;
  readonly target: string;
  readonly subjectId: string;
  /** A fixed reason code, when the action has one. */
  readonly reason?: string;
  readonly after: Record<string, unknown>;
  /** Left out when the action is only audited (a code view emits no domain event). */
  readonly event?: { readonly type: string; readonly payload: Record<string, unknown> };
}

/** One audit entry and, when asked, one domain event, in the caller's transaction (R-SEC-027). */
export async function writeTrail(deps: TrailDeps, orgId: string, w: TrailWrite): Promise<void> {
  const write = { newId: deps.newId, now: deps.now, allowField: allowAttendanceField };
  await record(
    deps.auditTx,
    orgId,
    {
      actorId: w.actorId,
      action: w.action,
      target: w.target,
      categories: [ATTENDANCE_CATEGORY],
      after: w.after,
      subjectIds: [w.subjectId],
      ...(w.reason === undefined ? {} : { reason: w.reason }),
    },
    write,
  );
  if (w.event !== undefined) await emit(deps.auditTx, orgId, w.event, write);
}
