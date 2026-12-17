import { recordRead } from '../../audit';
import { HOURS_CATEGORY } from '../../hours';
import { requireRole } from '../../identity';
import type { Ctx } from '../../identity';
import { BookingError } from '../errors';
import { checkCtx } from '../guard';
import { parseRequestPath, unitPathOf } from '../paths';
import type { BookingRuntime, TxScope } from '../ports';
import { nowMs } from '../validate';
import { approve } from './approve';
import type { DecisionResult } from './approve';
import { endRequest, SYSTEM } from './end';
import { parseDecision } from './input';
import type { Decision } from './input';
import { loadRequest, refuseAudited, refused, runOutcome } from './load';
import type { Loaded } from './load';
import { isLive } from './timing';

export type { DecisionResult };

/** The disclosure record of the coordinator reading the request to decide it (R-PRV-031). */
async function disclose(scope: TxScope, ctx: Ctx, l: Loaded): Promise<void> {
  const disclosure = {
    subjectIds: [l.request.personId],
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
    categories: [HOURS_CATEGORY],
  } as const;
  await recordRead(scope.auditTx, ctx, l.requestPath, disclosure, scope);
}

/** Ends the request for a reason that is not the coordinator's choice or in the worker's hands. */
function endFor(
  scope: TxScope,
  l: Loaded,
  actorId: string,
  now: number,
  reason: DeclineReasonOrNull,
) {
  const state = reason === null ? 'expired' : 'declined';
  const { env, person, requestPath, request } = l;
  const toState = 'open';
  return endRequest({
    scope,
    env,
    person,
    requestPath,
    request,
    actorId,
    state,
    endReason: reason,
    now,
    toState,
  });
}
type DeclineReasonOrNull = Extract<Decision, { kind: 'decline' }>['reason'] | null;

async function decline(scope: TxScope, ctx: Ctx, l: Loaded, d: DeclineReasonOrNull, now: number) {
  const done = await endFor(scope, l, ctx.pid, now, d);
  const value: DecisionResult = {
    requestPath: l.requestPath,
    state: 'declined',
    version: done.version,
    allocatedMinutes: null,
  };
  return { ok: true, value } as const;
}

async function decideOnce(ctx: Ctx, path: string, d: Decision, version: number, scope: TxScope) {
  const ref = parseRequestPath(path);
  try {
    requireRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'unit_admin');
  } catch (error) {
    return refuseAudited(scope, ctx, path, error as Error & { code: string });
  }
  const l = await loadRequest(scope, path);
  if (ctx.pid === l.request.personId)
    return refuseAudited(
      scope,
      ctx,
      path,
      new BookingError('SELF_DECISION', 'You cannot decide your own request.'),
    );
  await disclose(scope, ctx, l);
  if (l.request.version !== version)
    throw new BookingError('STALE_VERSION', 'This request changed. Reload it.');
  if (l.request.state !== 'pending')
    throw new BookingError('REQUEST_NOT_PENDING', 'This request is not waiting for a decision.');
  const now = nowMs(scope.now);
  if (!isLive(Date.parse(l.request.expiresAt), now)) {
    await endFor(scope, l, SYSTEM, now, null);
    return refused(new BookingError('REQUEST_EXPIRED', 'This request has expired.'));
  }
  return d.kind === 'approve'
    ? approve(scope, ctx, l, d.textVersion, now)
    : decline(scope, ctx, l, d.reason, now);
}

/**
 * The coordinator's answer (flow 10). Only a unit admin of the slot's unit decides, never their own
 * request (R-HRS-053); a refused call is audited. The caller names the version they saw. A request
 * at or after its expiry is ended as expired and refused (R-HRS-040). An approval needs the ticked
 * confirmation, re-runs the claim checks, then in one transaction lowers this unit's allocation,
 * adds the slot's work and assigns the slot. A decline reopens the slot with a fixed code. Each
 * call writes a named disclosure record.
 */
// @rule R-HRS-053, R-HRS-059
export async function decideOverCap(
  ctx: unknown,
  requestPath: string,
  decision: unknown,
  version: number,
  runtime: BookingRuntime,
): Promise<DecisionResult> {
  const who = checkCtx(ctx);
  parseRequestPath(requestPath);
  const d = parseDecision(decision);
  if (!Number.isSafeInteger(version) || version < 1)
    throw new BookingError('INVALID_INPUT', 'The version is not valid.');
  return runOutcome(runtime, (scope) => decideOnce(who, requestPath, d, version, scope));
}
