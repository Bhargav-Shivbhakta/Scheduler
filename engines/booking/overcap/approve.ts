import { lowerAllocationForApproval } from '../../hours';
import type { ApprovalResult } from '../../hours';
import type { Ctx } from '../../identity';
import { claimedSlot, trailClaim } from '../claim';
import { eligibilityInput, requireEligible } from '../eligibility';
import { BookingError, recordInvalid } from '../errors';
import { loadPerson } from '../load';
import type { Env, PersonState } from '../load';
import { NO_CLAIM_CAPS } from '../no-caps';
import { assignmentPathOf, personPathOf, requestHoldPathOf } from '../paths';
import type { TxScope } from '../ports';
import type { BookedSlot } from '../types';
import { iso, nowMs } from '../validate';
import { withoutPending } from './booking-doc';
import type { Loaded } from './load';
import { refused } from './load';
import { previewFor, requireApprovable, requireEnabled } from './plan';
import { COORDINATOR_TEXT_VERSION, TOO_LOW_COORDINATOR_TEXT } from './text';
import { trailRequest } from './trail';
import type { RequestDoc, RequestState } from './types';

export interface DecisionResult {
  readonly requestPath: string;
  readonly state: RequestState;
  readonly version: number;
  /** The unit's grading allocation after an approval (minutes); null for a decline. */
  readonly allocatedMinutes: number | null;
}

/** The slot as the approval checks see it: open, unheld, and (admin move) without claim caps. */
function checkView(env: Env, request: RequestDoc): Env {
  const caps = request.origin === 'claim' ? {} : NO_CLAIM_CAPS;
  return {
    ...env,
    slot: { ...env.slot, state: 'open', holdUntil: null },
    requestHold: undefined,
    assignment: { ...env.assignment, holdBy: null },
    unitPolicy: { ...env.unitPolicy, ...caps },
  };
}

/** Every claim check except the soft limit, on the worker's state without this request (R-HRS-027). */
// @rule R-HRS-027
function recheckApproval(l: Loaded, p: PersonState, now: number): void {
  const pending = p.booking.pending.filter((r) => r.requestPath !== l.requestPath);
  const person = { ...p, booking: { ...p.booking, pending } };
  const surveyGate = l.request.origin === 'claim';
  const input = eligibilityInput(checkView(l.env, l.request), person, {
    now,
    surveyGate,
    mode: 'approval',
  });
  requireEligible(input);
}

function bookedFor(l: Loaded): BookedSlot {
  const ref = l.person.booking.pending.find((r) => r.requestPath === l.requestPath);
  if (ref === undefined) throw recordInvalid('booking');
  const { startsAt, endsAt, minutes, slotPath, unitId, eventId } = ref;
  const { bufferMinutes } = l.env.unitPolicy;
  const eventVersion = l.env.event.version;
  return { slotPath, unitId, eventId, startsAt, endsAt, minutes, bufferMinutes, eventVersion };
}

/** The assignment: a held slot becomes assigned (and claimed); a kept one already is. */
async function assign(scope: TxScope, l: Loaded, p: PersonState, now: number): Promise<void> {
  const { env, request } = l;
  const base = withoutPending(p.booking, l.requestPath, now, request.personId);
  scope.tx.set(p.bookingPath, { ...base, assignments: [...base.assignments, bookedFor(l)] });
  if (request.origin !== 'claim') return;
  const slot = claimedSlot(env, iso(now));
  scope.tx.set(env.slotPath, slot);
  scope.tx.delete(requestHoldPathOf(env.slotPath));
  const claimedAt = iso(now);
  const assignment = { assigneeId: p.pid, hostIds: env.event.hostIds, claimedAt, holdBy: null };
  scope.tx.set(assignmentPathOf(env.slotPath), assignment);
  await trailClaim(scope, env, slot, p.pid);
}

/** The unit's own grading cannot cover the cut: neutral words, no other unit named (R-HRS-050). */
async function notApprovable(scope: TxScope, ctx: Ctx, l: Loaded) {
  const t = { actorId: ctx.pid, name: 'notApprovable', requestPath: l.requestPath };
  await trailRequest(scope, l.env.ref.orgId, { ...t, request: l.request });
  const details = {
    limitMinutes: l.env.orgPolicy.softWeeklyMinutes,
    expiresAt: l.request.expiresAt,
  };
  return refused(
    new BookingError('ALLOCATION_TOO_LOW', TOO_LOW_COORDINATOR_TEXT, undefined, details),
  );
}

/** The cut is now bigger than the worker agreed to: they must confirm again (R-HRS-056). */
async function reconfirm(scope: TxScope, ctx: Ctx, l: Loaded) {
  const t = { actorId: ctx.pid, name: 'reconfirmNeeded', requestPath: l.requestPath };
  await trailRequest(scope, l.env.ref.orgId, { ...t, request: l.request });
  return refused(
    new BookingError('NEEDS_WORKER_RECONFIRM', 'The worker must confirm the new hours first.'),
  );
}

/** The writes of a successful approval, after Hours lowered the allocation and added the work. */
async function approved(scope: TxScope, ctx: Ctx, l: Loaded, p: PersonState, text: string) {
  const now = scope.now().getTime();
  const { request } = l;
  const result = await applyHours(scope, ctx, l, p);
  await assign(scope, l, p, now);
  const done: RequestDoc = {
    ...request,
    state: 'approved',
    coordinatorConfirmed: true,
    coordinatorTextVersion: text,
    decidedBy: ctx.pid,
    decidedAt: iso(now),
    approvedAt: iso(now),
    version: request.version + 1,
  };
  scope.tx.set(l.requestPath, done);
  const extra = { weekKey: result.weekKey, maxMinutes: result.allocatedMinutes };
  const t = { actorId: ctx.pid, name: 'approved', requestPath: l.requestPath, request: done };
  await trailRequest(scope, l.env.ref.orgId, { ...t, extra });
  const value: DecisionResult = {
    requestPath: l.requestPath,
    state: 'approved',
    version: done.version,
    allocatedMinutes: result.allocatedMinutes,
  };
  return { ok: true, value } as const;
}

/** Hours lowers this unit's allocation and adds the slot's work in one write (R-HRS-049, R-HRS-050). */
async function applyHours(scope: TxScope, ctx: Ctx, l: Loaded, p: PersonState) {
  const { env, request } = l;
  const input = {
    slotPath: env.slotPath,
    startsAt: Date.parse(env.slot.startsAt),
    minutes: env.slot.creditMinutes,
    requestExpiresAt: Date.parse(request.expiresAt),
  };
  const person = personPathOf(env.ref.orgId, p.pid);
  return requireApplied(
    await lowerAllocationForApproval(scope.tx, ctx, person, env.unitPath, input, scope),
  );
}

/** Hours was just asked the same question in this transaction (the preview); a refusal now is a broken ledger. */
export function requireApplied(done: ApprovalResult): Extract<ApprovalResult, { ok: true }> {
  if (!done.ok) throw recordInvalid('ledger');
  return done;
}

/**
 * Approving: the coordinator's ticked confirmation (current text version), every claim check but
 * the soft limit again, then the unit's allocation must be able to cover the cut (else the request
 * stays open, ALLOCATION_TOO_LOW) and not be deeper than the worker confirmed (else
 * NEEDS_WORKER_RECONFIRM); only then do Hours, the slot and the record change, all together.
 */
// @rule R-HRS-056
export async function approve(scope: TxScope, ctx: Ctx, l: Loaded, text: string, now: number) {
  if (text !== COORDINATOR_TEXT_VERSION)
    throw new BookingError('INVALID_INPUT', 'The confirmation text is out of date.');
  requireEnabled(l.env); // switching requests off ends open ones; none is approved while off
  const p = await loadPerson(scope.tx, l.env, l.request.personId, nowMs(scope.now));
  recheckApproval(l, p, now);
  const preview = await previewFor(scope, l.env, p, Date.parse(l.request.expiresAt));
  if (!preview.ok && preview.reason === 'ALLOCATION_TOO_LOW') return notApprovable(scope, ctx, l);
  const view = requireApprovable(preview);
  if (view.newAllocatedMinutes < (l.request.confirmedMaxGradingMinutes as number))
    return reconfirm(scope, ctx, l);
  return approved(scope, ctx, l, p, text);
}
