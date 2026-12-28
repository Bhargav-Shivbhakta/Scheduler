import type { Ctx } from '../../identity';
import { tryEachSlot } from '../claim-any';
import { eligibilityInput, requireEligible } from '../eligibility';
import { requireEnrolConfirmation } from '../enrol-confirm';
import { invalidInput } from '../errors';
import { checkCtx, requireUnitRole } from '../guard';
import { holdsSlot } from '../held';
import { requireNotHost } from '../host-check';
import { loadEnv, loadPerson } from '../load';
import type { Env, PersonState } from '../load';
import { parseEventPath, parseSlotPath, unitPathOf } from '../paths';
import { requireOpenAndFree } from '../precheck';
import type { BookingRuntime, TxScope } from '../ports';
import { takeClaimAttempt } from '../rate-limit';
import { iso, nowMs } from '../validate';
import { writeSlotHold } from '../hold-doc';
import { withPending } from './booking-doc';
import { parseRequestInput } from './input';
import type { RequestInput } from './input';
import { needsReason, planRequest } from './plan';
import type { Numbers, Plan } from './plan';
import { expireStaleHold } from './stale';
import { trailRequest } from './trail';
import { WORKER_TEXT_VERSION } from './text';
import type { PendingRef, RequestDoc } from './types';
import { requesterPathOf, requestPathOf } from '../paths';
import { HOURS_CATEGORY } from '../../hours';

export interface RequestResult {
  readonly requestPath: string;
  readonly slotPath: string;
  readonly state: 'pending';
  /** When the worker's request lapses and the slot reopens (UTC ISO). */
  readonly expiresAt: string;
  readonly version: number;
}

/** The worker's second step: the exact numbers shown, with this text version, confirmed (R-HRS-056). */
export function requireConfirmed(input: RequestInput, plan: Numbers): number {
  const same =
    input.textVersion === WORKER_TEXT_VERSION && input.maxGradingMinutes === plan.maxGradingMinutes;
  if (!same) throw needsReason(plan);
  return plan.maxGradingMinutes;
}

function newRequest(env: Env, p: PersonState, input: RequestInput, plan: Plan, now: number) {
  const doc: RequestDoc = {
    personId: p.pid,
    slotPath: env.slotPath,
    unitId: env.ref.unitId,
    eventId: env.ref.eventId,
    weekKey: plan.weekKey,
    requestedMinutes: env.slot.creditMinutes,
    origin: 'claim',
    reasonCode: input.reasonCode,
    state: 'pending',
    workerConfirmed: true,
    confirmedMaxGradingMinutes: plan.maxGradingMinutes,
    confirmationTextVersion: WORKER_TEXT_VERSION,
    otherCampusJob: input.otherCampusJob,
    coordinatorConfirmed: false,
    coordinatorTextVersion: null,
    createdAt: iso(now),
    expiresAt: iso(plan.expiresAt),
    reminderAt: iso(plan.reminderAt),
    reminderSent: false,
    decidedBy: null,
    decidedAt: null,
    endReason: null,
    approvedAt: null,
    version: 1,
  };
  return doc;
}

/** The booking-record reference that makes a request count for caps and conflicts (R-HRS-057). */
export function pendingRef(
  env: Env,
  doc: RequestDoc,
  requestPath: string,
  origin: RequestDoc['origin'],
): PendingRef {
  return {
    slotPath: env.slotPath,
    unitId: env.ref.unitId,
    eventId: env.ref.eventId,
    startsAt: Date.parse(env.slot.startsAt),
    endsAt: Date.parse(env.slot.endsAt),
    minutes: env.slot.creditMinutes,
    bufferMinutes: env.unitPolicy.bufferMinutes,
    eventVersion: env.event.version,
    requestPath,
    weekKey: doc.weekKey,
    expiresAt: Date.parse(doc.expiresAt),
    origin,
  };
}

/**
 * Holds one open slot for the worker exactly as an ordinary hold does (R-PRV-031, T-53): the public
 * slot is `held`, the private assignment names nobody, the server-only hold record has the request.
 */
async function write(scope: TxScope, env: Env, p: PersonState, doc: RequestDoc, now: number) {
  const path = requestPathOf(env.unitPath, scope.newId());
  const until = Date.parse(doc.expiresAt);
  const requestId = path.split('/').pop() as string;
  writeSlotHold(scope, env, { now, holderId: p.pid, until, requestId });
  scope.tx.set(path, doc);
  // The one-request-per-event marker, kept under the hours retention and legal holds (R-HRS-063).
  scope.tx.set(requesterPathOf(env.eventPath, p.pid), {
    requestId,
    createdAt: iso(now),
    categories: [HOURS_CATEGORY],
    subjectIds: [p.pid],
  });
  scope.tx.set(
    p.bookingPath,
    withPending(p.booking, pendingRef(env, doc, path, 'claim'), now, p.pid),
  );
  const extra = {
    weekKey: doc.weekKey,
    expiresAt: doc.expiresAt,
    maxMinutes: doc.confirmedMaxGradingMinutes as number,
  };
  const t = { actorId: p.pid, name: 'requested', requestPath: path, request: doc, extra };
  await trailRequest(scope, env.ref.orgId, t);
  return path;
}

/** One attempt at one slot: the checks of a claim, then the request's own checks, then the hold. */
// @rule R-HRS-021, R-HRS-057
export async function requestOnce(
  ctx: Ctx,
  input: RequestInput,
  slotPath: string,
  scope: TxScope,
): Promise<RequestResult> {
  const ref = parseSlotPath(slotPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const now = nowMs(scope.now);
  await requireOpenAndFree(scope.tx, slotPath, ctx.pid, now);
  const env = await loadEnv(scope.tx, slotPath);
  if (holdsSlot(env, ctx.pid)) throw invalidInput('You already hold a slot in this event.');
  requireNotHost(env, ctx.pid);
  const person = await loadPerson(scope.tx, env, ctx.pid, nowMs(scope.now));
  const verdict = requireEligible(eligibilityInput(env, person, { now, surveyGate: true }));
  await requireEnrolConfirmation(scope.tx, env, ctx.pid); // P-42, after the enrolled block
  if (!verdict.needsOverCapRequest)
    throw invalidInput('This slot can be claimed without a request.');
  const plan = await planRequest(scope, env, person, now);
  requireConfirmed(input, plan);
  await expireStaleHold(scope, env, now);
  const doc = newRequest(env, person, input, plan, now);
  const requestPath = await write(scope, env, person, doc, now);
  return { requestPath, slotPath, state: 'pending', expiresAt: doc.expiresAt, version: 1 };
}

/**
 * The worker's request for approval to claim a slot of this event that would take them over the
 * soft limit. The first call (no confirmation) answers NEEDS_HOUR_REASON with the worker's own
 * numbers and holds nothing; the second, with the exact maximum and text version shown, holds one
 * slot and asks the coordinator. Refused when the university has not switched requests on
 * (HOUR_CAP_SOFT), too close to the event (OVER_CAP_TOO_LATE), when another request is open that
 * week, or when no approval could succeed (OVER_CAP_NOT_APPROVABLE). Slots are tried like
 * `claimAny` does.
 */
// @rule R-HRS-019, R-HRS-056
export async function requestOverCap(
  ctx: unknown,
  eventPath: string,
  rawInput: unknown,
  runtime: BookingRuntime,
): Promise<RequestResult> {
  const who = checkCtx(ctx);
  const ref = parseEventPath(eventPath);
  requireUnitRole(who, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const input = parseRequestInput(rawInput);
  await takeClaimAttempt(who, runtime);
  return tryEachSlot(who, eventPath, runtime, (path, scope) =>
    requestOnce(who, input, path, scope),
  );
}
