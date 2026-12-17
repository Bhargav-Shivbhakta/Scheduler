import { removeWork } from '../hours';
import { recordInvalid } from './errors';
import { requireTransition } from './lifecycle';
import type { BookingState, Env } from './load';
import { assignmentPathOf, dropPathOf } from './paths';
import type { TxScope } from './ports';
import type { SlotResult } from './claim';
import { writeTrail } from './trail';
import type { BookingDoc, DropDoc, ReleaseReason, SlotDoc } from './types';
import { iso } from './validate';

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
    updatedBy: 'system',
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
    termId: r.env.offering.termId,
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
        reason: r.reason,
        ...extra,
      },
    },
  });
}
