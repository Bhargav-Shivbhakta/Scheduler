import type { TxScope } from '../booking';
import { deciderRole, requireDecider } from './decider';
import { buildCheckin } from './docs';
import { AttendanceError, invalidInput, recordInvalid } from './errors';
import { checkCtx, notAuthorized } from './guard';
import { loadEvent } from './load';
import { checkinPathOf, parseEventPath, unitPathOf } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { loadCheckin } from './slot';
import { AMEND_REASONS, parseSubstitution } from './substitution';
import type { AmendReason, SubstitutionDoc } from './substitution';
import type { EventRef } from './paths';
import { writeTrail } from './trail';
import { CONTEST_WINDOW_MS } from './types';
import { instantOf, iso, nowMs, requireOneOf } from './validate';
import type { Ctx } from '../identity';

const SUB_PATH =
  /^(orgs\/[A-Za-z0-9_-]{1,64}\/units\/[A-Za-z0-9_-]{1,64})\/substitutions\/[A-Za-z0-9_-]{1,80}$/;

interface Amend {
  readonly sub: SubstitutionDoc;
  readonly subPath: string;
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly hostIds: readonly string[];
  readonly reason: AmendReason;
  readonly now: number;
}

async function writeAmended(scope: TxScope, ctx: Ctx, k: Amend): Promise<void> {
  const { sub, subPath, ref, eventPath, hostIds, reason, now } = k;
  const original = await loadCheckin(scope.tx, ref, sub.absentPersonId);
  if (original?.status !== 'no_check_in' || original.substitutedBy !== true)
    throw recordInvalid('check-in');
  const at = iso(now);
  const target = checkinPathOf(ref, sub.absentPersonId);
  const over = { status: 'substituted', at } as const;
  scope.tx.set(target, buildCheckin(ref, sub.absentPersonId, hostIds, at, original, over));
  scope.tx.set(subPath, {
    ...sub,
    originalAbsent: false,
    amendedAt: at,
    amendedBy: ctx.pid,
    amendReason: reason,
    updatedAt: at,
  });
  await writeTrail(scope, ref.orgId, {
    actorId: ctx.pid,
    action: 'attendance.walkInAmended',
    target: subPath,
    subjectId: sub.absentPersonId,
    reason,
    after: { personId: sub.absentPersonId, status: 'substituted' },
    event: {
      type: 'attendance.walkInAmended',
      payload: { path: target, eventPath, personId: sub.absentPersonId },
    },
  });
}

async function amendOnce(scope: TxScope, ctx: Ctx, subPath: string, reason: AmendReason) {
  const raw = await scope.tx.get<unknown>(subPath);
  if (raw === undefined) throw new AttendanceError('NOT_CONTESTABLE', 'There is no such record.');
  const sub = parseSubstitution(raw);
  const eventPath = `${(SUB_PATH.exec(subPath) as RegExpExecArray)[1]}/events/${sub.eventId}`;
  const ref = parseEventPath(eventPath);
  if (ref.orgId !== ctx.orgId) throw notAuthorized();
  if (sub.amendedAt !== undefined)
    throw new AttendanceError('ALREADY_DECIDED', 'This was already changed.');
  const now = nowMs(scope.now);
  const decidedAt = instantOf(sub.decidedAt);
  if (sub.status !== 'approved' || sub.originalAbsent !== true || decidedAt === undefined)
    throw new AttendanceError('NOT_CONTESTABLE', 'This outcome cannot be changed.');
  if (now >= decidedAt + CONTEST_WINDOW_MS)
    throw new AttendanceError('WINDOW_CLOSED', 'It is too late to change this.');
  const event = await loadEvent(scope.tx, ref, eventPath);
  const unit = unitPathOf(ref);
  await requireDecider(scope.tx, ctx, unit, deciderRole(ctx, unit), [
    sub.absentPersonId,
    sub.walkInPersonId,
    ...event.hostIds,
  ]);
  await writeAmended(scope, ctx, {
    sub,
    subPath,
    ref,
    eventPath,
    hostIds: event.hostIds,
    reason,
    now,
  });
}

/**
 * The department coordinator reverses an "original worker was absent" outcome within 21 days of the
 * decision (R-CHK-049, `walkIns.amend`): the original worker's record goes from "No check-in
 * recorded" to the neutral "Covered by another worker", with no no-show, and the original is told. The hours
 * stay with the walk-in; crediting both people (`#orig`) is designed, not built. It happens once,
 * with a fixed reason, by a decider who is not a party, and is audited. A correction request
 * (`correct`) on such a record stays refused.
 */
// @rule R-CHK-049
export async function amendWalkIn(
  rawCtx: unknown,
  subPath: string,
  reasonCode: unknown,
  deps: AttendanceDeps,
): Promise<void> {
  const ctx = checkCtx(rawCtx);
  const reason = requireOneOf(AMEND_REASONS, reasonCode, 'reason');
  if (!SUB_PATH.test(subPath)) throw invalidInput('The substitution path is not valid.');
  await withRetry(deps.runtime, (scope) => amendOnce(scope, ctx, subPath, reason));
}
