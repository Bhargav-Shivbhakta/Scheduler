import { moveWorkerSlot } from '../booking';
import type { TxScope } from '../booking';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { AttendanceError } from './errors';
import { checkCtx, notAuthorized } from './guard';
import { parseCheckinPath, unitPathOf } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { requireAssigned } from './slot';
import { parseCheckin } from './docs';
import { writeTrail } from './trail';
import {
  CONTEST_REASONS,
  CONTEST_WINDOW_MS,
  CORRECTION_OUTCOMES,
  CORRECTION_REASONS,
  DECISION_DUE_MS,
} from './types';
import type { CheckinDoc, CorrectionOutcome, CorrectionReason } from './types';
import { instantOf, iso, nowMs, requireOneOf } from './validate';
import { recordInvalid } from './errors';

/** Loads a check-in by its path, and checks the copies in it agree with the path. */
async function loadByPath(
  tx: { get<T>(path: string): Promise<T | undefined> },
  checkinPath: string,
): Promise<{ doc: CheckinDoc; orgId: string; unitId: string }> {
  const { orgId, unitId, id } = parseCheckinPath(checkinPath);
  const raw = await tx.get<unknown>(checkinPath);
  if (raw === undefined) throw new AttendanceError('NOT_CONTESTABLE', 'There is no such record.');
  const doc = parseCheckin(raw);
  if (doc.unitId !== unitId || `${doc.eventId}_${doc.personId}` !== id)
    throw recordInvalid('check-in');
  return { doc, orgId, unitId };
}

const eventPathOf = (orgId: string, doc: CheckinDoc): string =>
  `orgs/${orgId}/units/${doc.unitId}/events/${doc.eventId}`;

/**
 * The worker asks for a correction of "No check-in recorded" within 21 days of the record
 * (legal T11-1 d). Only the person the record is about may ask, once; a repeat returns the first
 * request unchanged. The reason is a fixed code. It sets a date by which an admin should decide
 * and emits `attendance.contested` for the unit's admins.
 */
// @rule R-CHK-021
export async function contest(
  rawCtx: unknown,
  checkinPath: string,
  reasonCode: unknown,
  deps: Pick<AttendanceDeps, 'runtime'>,
): Promise<CheckinDoc> {
  const ctx = checkCtx(rawCtx);
  const reason = requireOneOf(CONTEST_REASONS, reasonCode, 'reason');
  return withRetry(deps.runtime, async (scope) => {
    const now = nowMs(scope.now);
    const { doc, orgId } = await loadByPath(scope.tx, checkinPath);
    if (orgId !== ctx.orgId || doc.personId !== ctx.pid) throw notAuthorized();
    if (doc.contest !== null) return doc;
    const recordedAt = instantOf(doc.at);
    if (doc.status !== 'no_check_in' || recordedAt === undefined)
      throw new AttendanceError('NOT_CONTESTABLE', 'There is nothing to correct on this record.');
    if (now >= recordedAt + CONTEST_WINDOW_MS)
      throw new AttendanceError('WINDOW_CLOSED', 'The time to ask for a correction has passed.');
    const decideBy = iso(now + DECISION_DUE_MS);
    const next: CheckinDoc = {
      ...doc,
      contest: { at: iso(now), reasonCode: reason, decideBy },
      updatedAt: iso(now),
    };
    scope.tx.set(checkinPath, next);
    await writeTrail(scope, orgId, {
      actorId: ctx.pid,
      action: 'attendance.contested',
      target: checkinPath,
      subjectId: ctx.pid,
      reason,
      after: { personId: ctx.pid, status: doc.status, decideBy },
      event: {
        type: 'attendance.contested',
        payload: { path: checkinPath, eventPath: eventPathOf(orgId, doc), personId: ctx.pid },
      },
    });
    return next;
  });
}

interface Decision {
  readonly checkinPath: string;
  readonly decision: CorrectionOutcome;
  readonly reason: CorrectionReason;
}

async function correctOnce(scope: TxScope, ctx: Ctx, d: Decision): Promise<CheckinDoc> {
  const now = nowMs(scope.now);
  const { doc, orgId } = await loadByPath(scope.tx, d.checkinPath);
  if (doc.personId === ctx.pid) throw notAuthorized('You cannot decide your own record.');
  if (doc.correction !== null) {
    if (doc.correction.outcome === d.decision) return doc;
    throw new AttendanceError('ALREADY_DECIDED', 'This request was already decided.');
  }
  if (doc.contest === null)
    throw new AttendanceError('NOT_CONTESTABLE', 'Nobody has asked for a correction here.');
  const at = iso(now);
  const present = d.decision === 'present';
  const next: CheckinDoc = {
    ...doc,
    status: present ? 'present' : doc.status,
    method: present ? 'correction' : doc.method,
    correction: { at, outcome: d.decision, reasonCode: d.reason, decidedBy: ctx.pid },
    updatedAt: at,
  };
  const eventPath = eventPathOf(orgId, doc);
  if (present) {
    const slot = await requireAssigned(scope.tx, eventPath, doc.personId);
    moveWorkerSlot(scope.tx, slot, 'checked_in', scope.now);
  }
  scope.tx.set(d.checkinPath, next);
  await writeTrail(scope, orgId, {
    actorId: ctx.pid,
    action: 'attendance.corrected',
    target: d.checkinPath,
    subjectId: doc.personId,
    reason: d.reason,
    after: { personId: doc.personId, status: next.status, outcome: d.decision },
    event: {
      type: 'attendance.corrected',
      payload: { path: d.checkinPath, eventPath, personId: doc.personId, outcome: d.decision },
    },
  });
  return next;
}

/**
 * A unit admin who is not the worker decides a contested record (legal T11-1 d). `present` moves
 * the slot back to `checked_in` through Booking and the record to present (method `correction`);
 * `upheld` keeps it and closes the request. One decision only: the same one again changes
 * nothing, a different one is refused. Audited, with a fixed reason, and
 * `attendance.corrected` is emitted so Hours and Reporting update.
 */
// @rule R-CHK-021
export async function correct(
  rawCtx: unknown,
  checkinPath: string,
  outcome: unknown,
  reasonCode: unknown,
  deps: Pick<AttendanceDeps, 'runtime'>,
): Promise<CheckinDoc> {
  const ctx = checkCtx(rawCtx);
  const decision = requireOneOf(CORRECTION_OUTCOMES, outcome, 'outcome');
  const reason = requireOneOf(CORRECTION_REASONS, reasonCode, 'reason');
  requireRole(ctx, unitPathOf(parseCheckinPath(checkinPath)), 'unit_admin');
  return withRetry(deps.runtime, (scope) =>
    correctOnce(scope, ctx, { checkinPath, decision, reason }),
  );
}
