import { removeWork } from '../hours';
import { checkDrop } from '../rules';
import type { Ctx } from '../identity';
import { BookingError, recordInvalid, viaRules } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { requireTransition } from './lifecycle';
import { loadBooking, loadEnv } from './load';
import type { BookingState, Env } from './load';
import { assignmentPathOf, dropPathOf, parseSlotPath, unitPathOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { withRetry } from './retry';
import type { SlotResult } from './claim';
import { writeTrail } from './trail';
import type { BookingDoc, DropDoc, ReleaseReason, SlotDoc } from './types';
import { iso, nowMs } from './validate';

export interface ReleaseRequest {
  readonly env: Env;
  readonly person: BookingState;
  readonly now: number;
  readonly actorId: string;
  readonly reason: ReleaseReason;
  /** `open` reopens the slot; `cancelled` ends it (event cancelled). */
  readonly toState: 'open' | 'cancelled';
  /** `slot.released` for a worker's own drop, `slot.unassigned` for any other release. */
  readonly eventType: 'slot.released' | 'slot.unassigned';
  /** Set only on a worker's own drop: whether it was late. Admin releases are never late. */
  readonly late: boolean | null;
  /** Minutes between the release and the start the worker relied on; null for a drop. */
  readonly noticeMinutes: number | null;
}

function withoutSlot(p: BookingState, slotPath: string, at: string, actorId: string): BookingDoc {
  const rest = p.booking.assignments.filter((a) => a.slotPath !== slotPath);
  if (rest.length === p.booking.assignments.length) throw recordInvalid('booking');
  return {
    ...p.booking,
    assignments: rest,
    version: p.booking.version + 1,
    updatedAt: at,
    updatedBy: actorId,
  };
}

/**
 * Puts one held slot back: the slot, its assignment, the booking record and the ledger change
 * together (R-DRP-004), and the audit entry and event follow in the same transaction. The ledger
 * week is the one of the start the assignment was booked with, so a moved event is released from
 * the week it was counted in (R-HRS-016).
 */
// @rule R-DRP-004
export async function releaseAssignment(scope: TxScope, r: ReleaseRequest): Promise<SlotResult> {
  const { env, person } = r;
  const at = iso(r.now);
  requireTransition(env.slot.state, r.toState);
  const booked = person.booking.assignments.find((a) => a.slotPath === env.slotPath);
  if (booked === undefined) throw recordInvalid('booking');
  const slot: SlotDoc = {
    ...env.slot,
    state: r.toState,
    holdUntil: null,
    version: env.slot.version + 1,
    updatedAt: at,
    updatedBy: r.actorId,
  };
  scope.tx.set(env.slotPath, slot);
  scope.tx.set(assignmentPathOf(env.slotPath), {
    assigneeId: null,
    hostIds: env.event.hostIds,
    claimedAt: null,
    holdBy: null,
  });
  scope.tx.set(person.bookingPath, withoutSlot(person, env.slotPath, at, r.actorId));
  const deps = { auditTx: scope.auditTx, now: scope.now, newId: scope.newId, actorId: r.actorId };
  await removeWork(scope.tx, person.personPath, env.slotPath, booked.startsAt, deps);
  if (r.late !== null) writeDrop(scope, r, at);
  await trailRelease(deps, r, slot);
  return {
    slotPath: env.slotPath,
    state: slot.state,
    version: slot.version,
    minutes: slot.creditMinutes,
    existing: false,
  };
}

function writeDrop(scope: TxScope, r: ReleaseRequest, at: string): void {
  const drop: DropDoc = {
    eventId: r.env.ref.eventId,
    slotId: r.env.ref.slotId,
    personId: r.person.pid,
    unitId: r.env.ref.unitId,
    at,
    late: r.late === true,
  };
  scope.tx.set(dropPathOf(r.env.ref.orgId, r.env.ref.unitId, scope.newId()), drop);
}

async function trailRelease(
  deps: Parameters<typeof writeTrail>[0],
  r: ReleaseRequest,
  slot: SlotDoc,
) {
  const extra = {
    ...(r.late === null ? {} : { late: r.late }),
    ...(r.noticeMinutes === null ? {} : { noticeMinutes: r.noticeMinutes }),
  };
  await writeTrail(deps, r.env.ref.orgId, {
    actorId: r.actorId,
    action: r.eventType,
    target: r.env.slotPath,
    subjectId: r.person.pid,
    reason: r.reason,
    before: { state: r.env.slot.state, version: r.env.slot.version },
    after: { state: slot.state, version: slot.version, minutes: slot.creditMinutes, ...extra },
    event: {
      type: r.eventType,
      payload: {
        path: r.env.slotPath,
        personId: r.person.pid,
        minutes: slot.creditMinutes,
        state: slot.state,
        ...extra,
      },
    },
  });
}

const current = (slotPath: string, env: Env): SlotResult => ({
  slotPath,
  state: env.slot.state,
  version: env.slot.version,
  minutes: env.slot.creditMinutes,
  existing: true,
});

async function dropOnce(ctx: Ctx, slotPath: string, scope: TxScope): Promise<SlotResult> {
  const ref = parseSlotPath(slotPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const env = await loadEnv(scope.tx, slotPath);
  const now = nowMs(scope.now);
  const decision = viaRules(() =>
    checkDrop({
      workerId: ctx.pid,
      assigneeId: env.assignment.assigneeId,
      event: env.event,
      unitPolicy: { lateDropHours: env.unitPolicy.lateDropHours },
      now,
    }),
  );
  if (!decision.ok) {
    const { reason } = decision;
    if (reason === 'NOT_ASSIGNEE') return current(slotPath, env);
    throw new BookingError(reason, 'This slot cannot be dropped now.');
  }
  const person = await loadBooking(scope.tx, env, ctx.pid);
  return releaseAssignment(scope, {
    env,
    person,
    now,
    actorId: ctx.pid,
    reason: 'worker_drop',
    toState: 'open',
    eventType: 'slot.released',
    late: decision.late,
    noticeMinutes: null,
  });
}

/**
 * Flow 5: a worker drops their own slot while the event is locked and has not started. The slot
 * reopens and the booking record, ledger and drop record change in one transaction. Dropping a
 * slot you do not hold returns its current state and changes nothing, so a worker can never
 * drop someone else's slot.
 */
// @rule R-DRP-001, R-DRP-002, R-DRP-005, R-DRP-010, R-DRP-011
export function releaseSlot(
  ctx: unknown,
  slotPath: string,
  runtime: BookingRuntime,
): Promise<SlotResult> {
  const who = checkCtx(ctx);
  parseSlotPath(slotPath);
  return withRetry(runtime, (scope) => dropOnce(who, slotPath, scope));
}
