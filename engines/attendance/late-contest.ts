import type { TxScope } from '../booking';
import type { Ctx } from '../identity';
import { deciderRole, requireDecider } from './decider';
import { parseCheckin } from './docs';
import { AttendanceError, recordInvalid } from './errors';
import { checkCtx, notAuthorized } from './guard';
import { parseCheckinPath, unitPathOf } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { writeTrail } from './trail';
import {
  LATE_CONTEST_REASONS,
  LATE_CONTEST_WINDOW_MS,
  LATE_DECIDE_MS,
  LATE_OUTCOMES,
} from './types';
import type { CheckinDoc, LateContestDoc } from './types';
import { instantOf, iso, nowMs, requireOneOf } from './validate';

async function load(scope: TxScope, checkinPath: string): Promise<CheckinDoc> {
  const { unitId, id } = parseCheckinPath(checkinPath);
  const raw = await scope.tx.get<unknown>(checkinPath);
  if (raw === undefined) throw new AttendanceError('NOT_CONTESTABLE', 'There is no such record.');
  const doc = parseCheckin(raw);
  if (doc.unitId !== unitId || `${doc.eventId}_${doc.personId}` !== id)
    throw recordInvalid('check-in');
  return doc;
}

const eventPathOf = (orgId: string, d: CheckinDoc): string =>
  `orgs/${orgId}/units/${d.unitId}/events/${d.eventId}`;

async function trailContested(
  scope: TxScope,
  ctx: Ctx,
  d: {
    checkinPath: string;
    doc: CheckinDoc;
    lateContest: LateContestDoc;
    reason: string;
  },
): Promise<void> {
  const { checkinPath, doc, lateContest, reason } = d;
  const orgId = parseCheckinPath(checkinPath).orgId;
  await writeTrail(scope, orgId, {
    actorId: ctx.pid,
    action: 'attendance.lateContested',
    target: checkinPath,
    subjectId: ctx.pid,
    reason,
    after: { personId: ctx.pid },
    event: {
      type: 'attendance.lateContested',
      payload: {
        path: checkinPath,
        eventPath: eventPathOf(orgId, doc),
        personId: ctx.pid,
        decideBy: lateContest.decideBy,
      },
    },
  });
}

/**
 * The worker the record is about asks once, within 21 days, for a record that says they checked
 * in after the event started to be corrected (L16-3, R-CHK-041). The reason is a fixed code. A
 * second request, a record without `late`, or a late request is `NOT_CONTESTABLE`.
 */
// @rule R-CHK-041
export async function contestLate(
  rawCtx: unknown,
  checkinPath: string,
  reasonCode: unknown,
  deps: AttendanceDeps,
): Promise<void> {
  const ctx = checkCtx(rawCtx);
  const { orgId } = parseCheckinPath(checkinPath);
  const reason = requireOneOf(LATE_CONTEST_REASONS, reasonCode, 'reason');
  if (orgId !== ctx.orgId) throw notAuthorized();
  await withRetry(deps.runtime, async (scope) => {
    const doc = await load(scope, checkinPath);
    if (doc.personId !== ctx.pid) throw notAuthorized('This is not your record.');
    const now = nowMs(scope.now);
    const at = instantOf(doc.at);
    const open = doc.late === true && doc.lateContest === undefined && at !== undefined;
    if (!open || now >= at + LATE_CONTEST_WINDOW_MS)
      throw new AttendanceError('NOT_CONTESTABLE', 'This record cannot be contested.');
    const lateContest: LateContestDoc = {
      at: iso(now),
      reasonCode: reason,
      outcome: null,
      decidedBy: null,
      decideBy: iso(now + LATE_DECIDE_MS),
    };
    scope.tx.set(checkinPath, { ...doc, lateContest, updatedAt: iso(now) });
    await trailContested(scope, ctx, { checkinPath, doc, lateContest, reason });
  });
}

interface Decided {
  readonly checkinPath: string;
  readonly doc: CheckinDoc;
  readonly outcome: 'upheld' | 'rejected';
  readonly eventPath: string;
}

async function trailDecided(scope: TxScope, ctx: Ctx, d: Decided): Promise<void> {
  const { checkinPath, doc, outcome, eventPath } = d;
  const cleared = outcome === 'upheld';
  const event = {
    type: cleared ? 'attendance.lateCleared' : 'attendance.lateRejected',
    payload: { path: checkinPath, eventPath, personId: doc.personId },
  };
  await writeTrail(scope, parseCheckinPath(checkinPath).orgId, {
    actorId: ctx.pid,
    action: cleared ? 'attendance.lateCleared' : 'attendance.lateRejected',
    target: checkinPath,
    subjectId: doc.personId,
    after: { personId: doc.personId, outcome },
    event,
  });
}

async function decideOnce(
  scope: TxScope,
  ctx: Ctx,
  checkinPath: string,
  outcome: 'upheld' | 'rejected',
): Promise<void> {
  const { orgId, unitId } = parseCheckinPath(checkinPath);
  const doc = await load(scope, checkinPath);
  const contest = doc.lateContest;
  if (contest === undefined || contest.outcome !== null)
    throw new AttendanceError('ALREADY_DECIDED', 'This request was already decided.');
  const unitPath = unitPathOf({ orgId, unitId });
  const eventPath = eventPathOf(orgId, doc);
  await requireDecider(scope.tx, ctx, unitPath, deciderRole(ctx, unitPath), [
    doc.personId,
    ...doc.hostIds,
  ]);
  const at = iso(nowMs(scope.now));
  const cleared = outcome === 'upheld';
  const next = {
    ...doc,
    late: cleared ? null : doc.late,
    ...(cleared ? { lateCleared: true as const } : {}),
    lateContest: { ...contest, outcome, decidedBy: ctx.pid },
    updatedAt: at,
  };
  scope.tx.set(checkinPath, next);
  await trailDecided(scope, ctx, { checkinPath, doc, outcome, eventPath });
}

/**
 * A unit admin who is neither the worker nor a host of the event decides the lateness request
 * (A-5). `upheld` sets `late: null` with `lateCleared: true` and tells the worker; `rejected`
 * keeps the record. One decision only; the decider sees this record and no other lateness.
 */
// @rule R-CHK-041
export async function decideLate(
  rawCtx: unknown,
  checkinPath: string,
  outcome: unknown,
  deps: AttendanceDeps,
): Promise<void> {
  const ctx = checkCtx(rawCtx);
  const out = requireOneOf(LATE_OUTCOMES, outcome, 'outcome');
  const { orgId } = parseCheckinPath(checkinPath);
  if (orgId !== ctx.orgId) throw notAuthorized();
  await withRetry(deps.runtime, (scope) => decideOnce(scope, ctx, checkinPath, out));
}
