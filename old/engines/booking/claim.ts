import { addWork } from '../hours';
import type { Ctx } from '../identity';
import { requireEnrolConfirmation } from './enrol-confirm';
import { holdsSlot } from './held';
import { requireNotHost } from './host-check';
import { requireOpenAndFree } from './precheck';
import { takeClaimAttempt } from './rate-limit';
import { clearReleasedNote } from './released-by-change';
import { requireEligible, eligibilityInput } from './eligibility';
import { needsReason, planRequest } from './overcap/plan';
import { expireStaleHold } from './overcap/stale';
import { checkCtx, requireUnitRole } from './guard';
import { loadEnv, loadPerson } from './load';
import type { Env, PersonState } from './load';
import { parseSlotPath, assignmentPathOf, holdPathOf, unitPathOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { withRetry } from './retry';
import { writeTrail } from './trail';
import { requireTransition } from './lifecycle';
import type { BookedSlot, BookingDoc, SlotDoc } from './types';
import { iso, nowMs } from './validate';

export interface SlotResult {
  readonly slotPath: string;
  readonly state: SlotDoc['state'];
  readonly version: number;
  readonly minutes: number;
  /** True when the call found the slot already in the asked state and wrote nothing. */
  readonly existing: boolean;
  /** Set by a drop: whether it counted as late (R-DRP-001). Claims leave it out. */
  readonly late?: boolean;
}

function bookedSlot(env: Env): BookedSlot {
  return {
    slotPath: env.slotPath,
    unitId: env.ref.unitId,
    eventId: env.ref.eventId,
    startsAt: Date.parse(env.slot.startsAt),
    endsAt: Date.parse(env.slot.endsAt),
    minutes: env.slot.creditMinutes,
    bufferMinutes: env.unitPolicy.bufferMinutes,
    eventVersion: env.event.version,
  };
}

function withClaim(env: Env, p: PersonState, at: string): BookingDoc {
  const mine = p.booking.activeHold?.slotPath === env.slotPath;
  return {
    ...p.booking,
    assignments: [...p.booking.assignments, bookedSlot(env)],
    activeHold: mine ? null : p.booking.activeHold,
    version: p.booking.version + 1,
    updatedAt: at,
    updatedBy: p.pid,
  };
}

export function claimedSlot(env: Env, at: string): SlotDoc {
  requireTransition(env.slot.state, 'assigned');
  return {
    ...env.slot,
    state: 'assigned',
    held: false,
    version: env.slot.version + 1,
    updatedAt: at,
    updatedBy: 'system',
  };
}

export async function trailClaim(
  deps: Parameters<typeof writeTrail>[0],
  env: Env,
  slot: SlotDoc,
  pid: string,
): Promise<void> {
  await writeTrail(deps, env.ref.orgId, {
    actorId: pid,
    action: 'slot.claimed',
    target: env.slotPath,
    subjectId: pid,
    before: { state: env.slot.state, version: env.slot.version },
    after: { state: slot.state, version: slot.version, minutes: slot.creditMinutes },
    event: {
      type: 'slot.claimed',
      payload: {
        path: env.slotPath,
        personId: pid,
        minutes: slot.creditMinutes,
        state: slot.state,
      },
    },
  });
}

/** The writes of a successful claim: slot, assignment, booking record, ledger, audit, event. */
async function writeClaim(
  scope: TxScope,
  env: Env,
  p: PersonState,
  now: number,
): Promise<SlotResult> {
  const at = iso(now);
  const slot = claimedSlot(env, at);
  const hostIds = env.event.hostIds;
  scope.tx.set(env.slotPath, slot);
  // The slot's own hold (a lapsed one, or the claimer's) ends with the claim.
  if (env.hold !== undefined) scope.tx.delete(holdPathOf(env.slotPath));
  scope.tx.set(assignmentPathOf(env.slotPath), {
    assigneeId: p.pid,
    hostIds,
    claimedAt: at,
  });
  scope.tx.set(p.bookingPath, withClaim(env, p, at));
  clearReleasedNote(scope, env, p.pid);
  const deps = { auditTx: scope.auditTx, now: scope.now, newId: scope.newId, actorId: p.pid };
  const startsAt = Date.parse(slot.startsAt);
  await addWork(
    scope.tx,
    p.personPath,
    env.slotPath,
    env.ref.unitId,
    startsAt,
    slot.creditMinutes,
    deps,
  );
  await trailClaim(deps, env, slot, p.pid);
  return {
    slotPath: env.slotPath,
    state: slot.state,
    version: slot.version,
    minutes: slot.creditMinutes,
    existing: false,
  };
}

/** One attempt of flow 4, inside the transaction the caller opened. */
export async function claimOnce(
  ctx: Ctx,
  slotPath: string,
  scope: TxScope,
  ownHoldOnly = false,
): Promise<SlotResult> {
  const ref = parseSlotPath(slotPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  await requireOpenAndFree(scope.tx, slotPath, ctx.pid, nowMs(scope.now), ownHoldOnly);
  const env = await loadEnv(scope.tx, slotPath);
  if (holdsSlot(env, ctx.pid))
    return {
      slotPath,
      state: env.slot.state,
      version: env.slot.version,
      minutes: env.slot.creditMinutes,
      existing: true,
    };
  requireNotHost(env, ctx.pid);
  const person = await loadPerson(scope.tx, env, ctx.pid, nowMs(scope.now));
  const now = nowMs(scope.now);
  const verdict = requireEligible(eligibilityInput(env, person, { now, surveyGate: true }));
  await requireEnrolConfirmation(scope.tx, env, ctx.pid); // P-42, after the enrolled block
  // Over the soft limit: the worker's own numbers come back, nothing is held (R-HRS-021).
  if (verdict.needsOverCapRequest) throw needsReason(await planRequest(scope, env, person, now));
  await expireStaleHold(scope, env, now);
  return writeClaim(scope, env, person, now);
}

/**
 * Flow 4: claims a slot for the caller, first come first served, in one transaction that
 * writes the slot, its assignment, the booking record, the ledger, the audit entry and the
 * event together. A contended transaction is run again from scratch; after 5 retries the
 * caller gets BUSY_RETRY. Claiming a slot you already hold returns it unchanged.
 */
// @rule R-CLM-013, R-CLM-019, R-CLM-020
export async function claimSlot(
  ctx: unknown,
  slotPath: string,
  runtime: BookingRuntime,
  options: { readonly ownHoldOnly?: boolean } = {},
): Promise<SlotResult> {
  const who = checkCtx(ctx);
  const ref = parseSlotPath(slotPath);
  requireUnitRole(who, unitPathOf(ref.orgId, ref.unitId), 'worker');
  await takeClaimAttempt(who, runtime);
  return withRetry(runtime, (scope) =>
    claimOnce(who, slotPath, scope, options.ownHoldOnly === true),
  );
}
