import { checkWalkIn, reassignSlot } from '../booking';
import type { TxScope } from '../booking';
import type { Ctx } from '../identity';
import { deciderRole, requireDecider } from './decider';
import { buildCheckin } from './docs';
import { AttendanceError, invalidInput, recordInvalid } from './errors';
import { checkCtx } from './guard';
import { loadEvent } from './load';
import { checkinPathOf, parseEventPath, unitPathOf } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { loadCheckin } from './slot';
import { parseSubstitution, SUBSTITUTION_REASONS, walkInLockPathOf } from './substitution';
import type { SubstitutionDoc, SubstitutionReason } from './substitution';
import { closeWithout, decided } from './walk-in-close';
import { writeTrail } from './trail';
import { CONFIRM_WINDOW_MS, CONTEST_WINDOW_MS } from './types';
import { instantOf, iso, nowMs, requireOneOf } from './validate';

const SUB_PATH =
  /^(orgs\/[A-Za-z0-9_-]{1,64}\/units\/[A-Za-z0-9_-]{1,64})\/substitutions\/[A-Za-z0-9_-]{1,80}$/;

function eventRefOf(subPath: string, sub: SubstitutionDoc): { ref: EventRef; eventPath: string } {
  const m = SUB_PATH.exec(subPath);
  if (m === null) throw invalidInput('The substitution path is not valid.');
  const eventPath = `${m[1]}/events/${sub.eventId}`;
  return { ref: parseEventPath(eventPath), eventPath };
}

async function approve(scope: TxScope, c: Ctx, sub: SubstitutionDoc, k: Decide): Promise<boolean> {
  const { ref, now, subPath } = k;
  const verdict = await checkWalkIn(scope, sub.slotPath, sub.walkInPersonId);
  if (!verdict.ok) {
    await writeTrail(scope, ref.orgId, {
      actorId: c.pid,
      action: 'attendance.walkInRefused',
      target: subPath,
      subjectId: c.pid,
      reason: verdict.reason,
      after: { eventPath: k.eventPath },
    });
    return false;
  }
  await reassignSlot(scope, sub.slotPath, {
    originalId: sub.absentPersonId,
    walkInId: sub.walkInPersonId,
    actorId: c.pid,
  });
  const at = iso(now);
  const walk = await loadCheckin(scope.tx, ref, sub.walkInPersonId);
  const over = { status: 'present', method: 'substitute', at, late: null } as const;
  scope.tx.set(
    checkinPathOf(ref, sub.walkInPersonId),
    buildCheckin(ref, sub.walkInPersonId, k.hostIds, at, walk, over),
  );
  await writeOriginal(scope, sub, k);
  scope.tx.set(subPath, {
    ...sub,
    status: 'approved',
    decidedAt: at,
    decidedBy: c.pid,
    reasonCode: 'approve_covered',
    originalAbsent: k.originalAbsent,
    updatedAt: at,
  });
  scope.tx.delete(walkInLockPathOf(ref, sub.walkInPersonId));
  await decided(scope, ref, sub, subPath, 'approved', c.pid, k.originalAbsent);
  return true;
}

/**
 * The original's record after an approval. Absent: "No check-in recorded", flagged as covered,
 * with the normal notice and contest route. Not absent: a neutral `substituted` record so the
 * summary can say "Covered by another worker". Either way their minutes already left their week.
 */
async function writeOriginal(scope: TxScope, sub: SubstitutionDoc, k: Decide): Promise<void> {
  const { ref, now } = k;
  const at = iso(now);
  const existing = await loadCheckin(scope.tx, ref, sub.absentPersonId);
  const target = checkinPathOf(ref, sub.absentPersonId);
  const over = k.originalAbsent
    ? ({ status: 'no_check_in', at, substitutedBy: true } as const)
    : ({ status: 'substituted', at } as const);
  scope.tx.set(target, buildCheckin(ref, sub.absentPersonId, k.hostIds, at, existing, over));
  if (!k.originalAbsent) return;
  await writeTrail(scope, ref.orgId, {
    actorId: 'system',
    action: 'attendance.noShow',
    target,
    subjectId: sub.absentPersonId,
    after: { personId: sub.absentPersonId, status: 'no_check_in' },
    event: {
      type: 'attendance.noShow',
      payload: {
        path: target,
        eventPath: k.eventPath,
        personId: sub.absentPersonId,
        confirmUntil: iso(Date.parse(sub.requestedAt) + CONFIRM_WINDOW_MS),
        contestUntil: iso(now + CONTEST_WINDOW_MS),
      },
    },
  });
}

interface Decide {
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly subPath: string;
  readonly now: number;
  readonly hostIds: readonly string[];
  readonly originalAbsent: boolean;
}

async function decideOnce(
  scope: TxScope,
  ctx: Ctx,
  subPath: string,
  d: { approve: boolean; reason: SubstitutionReason; originalAbsent: boolean },
): Promise<boolean> {
  const raw = await scope.tx.get<unknown>(subPath);
  if (raw === undefined) throw new AttendanceError('NOT_CONTESTABLE', 'There is no such record.');
  const sub = parseSubstitution(raw);
  const { ref, eventPath } = eventRefOf(subPath, sub);
  if (sub.status !== 'pending')
    throw new AttendanceError('ALREADY_DECIDED', 'This was already decided.');
  const now = nowMs(scope.now);
  if (now >= (instantOf(sub.expiresAt) as number))
    throw new AttendanceError('WINDOW_CLOSED', 'This request expired.');
  const event = await loadEvent(scope.tx, ref, eventPath);
  const unit = unitPathOf(ref);
  await requireDecider(scope.tx, ctx, unit, deciderRole(ctx, unit), [
    sub.absentPersonId,
    sub.walkInPersonId,
    ...event.hostIds,
  ]);
  const k = {
    ref,
    eventPath,
    subPath,
    now,
    hostIds: event.hostIds,
    originalAbsent: d.originalAbsent,
  };
  if (d.approve) return approve(scope, ctx, sub, k);
  const s = { subPath, outcome: 'declined', now, actorId: ctx.pid, reason: d.reason } as const;
  await closeWithout(scope, ref, sub, {
    ...s,
    originalAbsent: d.originalAbsent,
    hostIds: event.hostIds,
  });
  return true;
}

/**
 * A unit admin who is not the original, not the walk-in and not a host of the event decides a
 * pending walk-in (P-59, R-CHK-039). `originalAbsent` is required and has no default: a missing
 * value is `RECORD_INVALID` (L16-9). Approval runs the eligibility checks again in the same
 * transaction, then Booking hands the slot to the walk-in and both ledgers change together
 * (R-HRS-073). Declining leaves the original `unconfirmed` for the coordinator.
 */
// @rule R-CHK-039
export async function decideSubstitution(
  rawCtx: unknown,
  subPath: string,
  decision: unknown,
  originalAbsent: unknown,
  reasonCode: unknown,
  deps: AttendanceDeps,
): Promise<void> {
  const ctx = checkCtx(rawCtx);
  if (typeof originalAbsent !== 'boolean') throw recordInvalid('walk-in decision');
  const kind = requireOneOf(['approve', 'decline'] as const, decision, 'decision');
  const reason = requireOneOf(SUBSTITUTION_REASONS, reasonCode, 'reason');
  const approveIt = kind === 'approve';
  if (approveIt !== (reason === 'approve_covered')) throw invalidInput('The reason does not fit.');
  const ok = await withRetry(deps.runtime, (scope) =>
    decideOnce(scope, ctx, subPath, { approve: approveIt, reason, originalAbsent }),
  );
  if (!ok) throw new AttendanceError('WALKIN_NOT_ELIGIBLE', 'This walk-in cannot be approved.');
}
