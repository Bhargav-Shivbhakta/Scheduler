import { emit, record } from '../audit';
import type { AuditTx } from '../audit';
import { BOOKING_CATEGORY } from './types';

/**
 * The only fields a booking audit entry or event may carry: paths, minutes and states, never
 * busy times (R-PRV-029) and never free text.
 */
const FIELDS: ReadonlySet<string> = new Set([
  'state',
  'version',
  'minutes',
  'unitId',
  'slotPath',
  'personId',
  'late',
  'noticeMinutes',
  'cause',
  'path',
  'holdUntil',
  'reason',
  'expiresAt',
  'origin',
  'weekKey',
  'maxMinutes',
  'enabled',
  'instructionRef',
  'voided',
  'orgPath',
  'termId',
  'offeringId',
  'startsAt',
]);
export const allowBookingField = (path: string): boolean => FIELDS.has(path);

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
  readonly before?: Record<string, unknown>;
  readonly after: Record<string, unknown>;
  /** One of `RELEASE_REASONS` when the entry is a release; never free text. */
  readonly reason?: string;
  /** Retention categories; bookings by default, `hours` for over-limit requests (T2-008 row 13). */
  readonly categories?: readonly string[];
  readonly event: { readonly type: string; readonly payload: Record<string, unknown> };
}

/** One audit entry and one domain event, written in the caller's transaction (R-SEC-027). */
export async function writeTrail(deps: TrailDeps, orgId: string, w: TrailWrite): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowBookingField };
  await record(
    deps.auditTx,
    orgId,
    {
      actorId: w.actorId,
      action: w.action,
      target: w.target,
      categories: w.categories ?? [BOOKING_CATEGORY],
      after: w.after,
      ...(w.before === undefined ? {} : { before: w.before }),
      ...(w.reason === undefined ? {} : { reason: w.reason }),
      subjectIds: [w.subjectId],
    },
    writeDeps,
  );
  await emit(deps.auditTx, orgId, w.event, writeDeps);
}

/** One audit entry and no domain event, for a state change nobody needs to be told about. */
export async function writeAuditOnly(
  deps: TrailDeps,
  orgId: string,
  w: Omit<TrailWrite, 'event'>,
): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowBookingField };
  await record(
    deps.auditTx,
    orgId,
    {
      actorId: w.actorId,
      action: w.action,
      target: w.target,
      categories: w.categories ?? [BOOKING_CATEGORY],
      after: w.after,
      subjectIds: [w.subjectId],
    },
    writeDeps,
  );
}
