import { emit } from '../../audit';
import { noticeOf } from '../held';
import { recordInvalid } from '../errors';
import { holdPathOf, requesterPathOf } from '../paths';
import { requireTransition } from '../lifecycle';
import type { Env, BookingState } from '../load';
import type { TxScope } from '../ports';
import { releaseAssignment } from '../release-assignment';
import { allowBookingField } from '../trail';
import { holdEndedEvent } from './hold-ended';
import type { BookedSlot, ReleaseReason, SlotDoc } from '../types';
import { iso } from '../validate';
import { withoutPending } from './booking-doc';
import { trailRequest } from './trail';
import type { DeclineReason, PendingRef, RequestDoc, VoidReason } from './types';

export const SYSTEM = 'system';

export interface EndArgs {
  readonly scope: TxScope;
  readonly env: Env;
  readonly requestPath: string;
  readonly request: RequestDoc;
  /** The worker's booking state (membership, record and path). */
  readonly person: BookingState;
  readonly actorId: string;
  readonly state: 'declined' | 'expired' | 'withdrawn' | 'voided';
  readonly endReason: DeclineReason | VoidReason | null;
  readonly now: number;
  /** `cancelled` when the event itself was cancelled. */
  readonly toState: 'open' | 'cancelled';
}

const RELEASE_FOR: Readonly<Record<string, ReleaseReason>> = {
  event_moved: 'event_moved',
  event_cancelled: 'event_cancelled',
  roster_removed: 'roster_removal',
};

const bookedOf = (r: PendingRef): BookedSlot => ({
  slotPath: r.slotPath,
  unitId: r.unitId,
  eventId: r.eventId,
  startsAt: r.startsAt,
  endsAt: r.endsAt,
  minutes: r.minutes,
  bufferMinutes: r.bufferMinutes,
  eventVersion: r.eventVersion,
});

/** An open slot held by this request goes back to open (or cancelled); the marker is cleared. */
function reopenHeld(a: EndArgs, id: string): void {
  const { env, scope } = a;
  if (env.hold?.requestId !== id || env.slot.state !== 'open') throw recordInvalid('slot');
  if (a.toState === 'cancelled') requireTransition('open', 'cancelled');
  const slot: SlotDoc = {
    ...env.slot,
    state: a.toState,
    held: false,
    version: env.slot.version + 1,
    updatedAt: iso(a.now),
    updatedBy: SYSTEM,
  };
  scope.tx.set(env.slotPath, slot);
  scope.tx.delete(holdPathOf(env.slotPath));
  scope.tx.set(
    a.person.bookingPath,
    withoutPending(a.person.booking, a.requestPath, a.now, a.actorId),
  );
}

/** A request the system ended does not use up the worker's one request for the event (R-HRS-063). */
function forgetRequester(a: EndArgs): void {
  a.scope.tx.delete(requesterPathOf(a.env.eventPath, a.request.personId));
}

/** A kept assignment nobody confirmed (admin move) is released, never as a drop (R-HRS-052). */
async function releaseKept(a: EndArgs): Promise<void> {
  const ref = a.person.booking.pending.find((r) => r.requestPath === a.requestPath);
  if (ref === undefined) throw recordInvalid('booking');
  const booked = bookedOf(ref);
  const booking = {
    ...a.person.booking,
    assignments: [...a.person.booking.assignments, booked],
    pending: a.person.booking.pending.filter((r) => r !== ref),
  };
  const reason = RELEASE_FOR[a.endReason ?? ''] ?? 'hours_limit';
  await releaseAssignment(a.scope, {
    env: a.env,
    person: { ...a.person, booking },
    now: a.now,
    actorId: a.actorId,
    reason,
    toState: a.toState,
    eventType: 'slot.unassigned',
    late: null,
    noticeMinutes: noticeOf(booked, a.now),
  });
}

/**
 * Ends an open request: the request document, the worker's booking record, the slot and the
 * audit entry and events all change in this transaction. A held slot reopens (`slot.holdEnded`);
 * a kept assignment is released with `hours_limit` (or the event's own reason), never as a drop.
 * Nothing here is a drop or an input to score or discipline (R-HRS-033, R-HRS-058).
 */
// @rule R-HRS-029, R-HRS-058
export async function endRequest(a: EndArgs): Promise<RequestDoc> {
  const id = a.requestPath.split('/').pop() as string;
  const request: RequestDoc = {
    ...a.request,
    state: a.state,
    decidedBy: a.actorId === SYSTEM ? null : a.actorId,
    decidedAt: iso(a.now),
    endReason: a.endReason,
    version: a.request.version + 1,
  };
  a.scope.tx.set(a.requestPath, request);
  if (a.request.origin === 'claim') {
    reopenHeld(a, id);
    if (a.state === 'voided') forgetRequester(a);
  } else await releaseKept(a);
  const orgId = a.env.ref.orgId;
  await trailRequest(a.scope, orgId, {
    actorId: a.actorId,
    name: a.state,
    requestPath: a.requestPath,
    request,
  });
  if (a.toState === 'open') await announceReopened(a);
  return request;
}

/** `slot.holdEnded` (built by `holdEndedEvent`): eligible workers are offered the slot, no host is told. */
async function announceReopened(a: EndArgs): Promise<void> {
  const event = holdEndedEvent(a.env.slotPath, a.endReason ?? a.state);
  const deps = { newId: a.scope.newId, now: a.scope.now, allowField: allowBookingField };
  await emit(a.scope.auditTx, a.env.ref.orgId, event, deps);
}
