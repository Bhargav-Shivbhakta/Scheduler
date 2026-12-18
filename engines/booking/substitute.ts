import { addWork, removeWork } from '../hours';
import { checkEligibility } from '../rules';
import { requireEnrolConfirmation } from './enrol-confirm';
import { eligibilityInput } from './eligibility';
import { BookingError } from './errors';
import { bookedOf } from './held';
import { loadBooking, loadEnv, loadPerson } from './load';
import type { Env } from './load';
import { assignmentPathOf } from './paths';
import type { TxScope } from './ports';
import { moveWorkerSlot } from './set-attendance';
import { writeTrail } from './trail';
import type { BookingDoc } from './types';
import { iso, nowMs, requireId } from './validate';

/** Why a walk-in cannot be recorded. Kept in the server audit entry only (L16-1, R-CHK-043). */
export type WalkInVerdict =
  | { readonly ok: true; readonly confirmed: boolean }
  | { readonly ok: false; readonly reason: string };

/** The walk-in's own "not enrolled" yes for this offering (P-42, R-EXM-044); false when it is not on file. */
async function hasConfirmation(scope: TxScope, env: Env, pid: string): Promise<boolean> {
  try {
    await requireEnrolConfirmation(scope.tx, env, pid);
    return true;
  } catch (error) {
    if (error instanceof BookingError && error.code === 'NOT_ENROLLED_CONFIRMATION_REQUIRED')
      return false;
    throw error;
  }
}

/**
 * Whether a walk-in could hold this slot, by the same rules as a claim (P-59, R-CHK-038): active
 * worker of the unit, not enrolled in the course, no time conflict, weekly and daily caps, and
 * the hard and soft hour limits for the slot's week. The survey gate stays off (P-30). Over the
 * soft limit is refused, because no over-20 request is possible after the fact. The event is
 * read as it was at its start, since a claim is refused once an event has started. The walk-in's
 * own "not enrolled" yes is reported as `confirmed`: the host may record the walk-in without it,
 * but approval needs it (R-EXM-044).
 */
// @rule R-CHK-038
export async function checkWalkIn(
  scope: TxScope,
  slotPath: string,
  walkInId: string,
): Promise<WalkInVerdict> {
  const pid = requireId(walkInId, 'walk-in');
  const now = nowMs(scope.now);
  const env = await loadEnv(scope.tx, slotPath);
  if (env.offering.hostIds.includes(pid) || env.event.hostIds.includes(pid))
    return { ok: false, reason: 'IS_HOST' };
  let person;
  try {
    person = await loadPerson(scope.tx, env, pid, now);
  } catch (error) {
    if (error instanceof BookingError && error.code === 'BOOKING_RECORD_MISSING')
      return { ok: false, reason: 'NO_BOOKING_RECORD' };
    throw error;
  }
  const input = eligibilityInput(env, person, { now, surveyGate: false });
  const result = checkEligibility({
    ...input,
    now: input.event.startsAt - 1,
    slot: { ...input.slot, state: 'open', holdBy: null, holdUntil: null },
    event: { ...input.event, status: 'locked' },
  });
  if (!result.ok) return { ok: false, reason: result.reason };
  if (result.needsOverCapRequest) return { ok: false, reason: 'HOUR_CAP_SOFT' };
  return { ok: true, confirmed: await hasConfirmation(scope, env, pid) };
}

const without = (b: BookingDoc, slotPath: string, at: string, by: string): BookingDoc => ({
  ...b,
  assignments: b.assignments.filter((a) => a.slotPath !== slotPath),
  version: b.version + 1,
  updatedAt: at,
  updatedBy: by,
});

interface Move {
  readonly from: Awaited<ReturnType<typeof loadBooking>>;
  readonly to: Awaited<ReturnType<typeof loadBooking>>;
  readonly booked: ReturnType<typeof bookedOf>;
  readonly slotPath: string;
  readonly at: string;
  readonly actorId: string;
}

/** The original's booking loses the shift and the walk-in's gains it (two records, one write each). */
function moveBooked(scope: TxScope, m: Move): void {
  const { from, to, booked, slotPath, at, actorId } = m;
  scope.tx.set(from.bookingPath, without(from.booking, slotPath, at, actorId));
  scope.tx.set(to.bookingPath, {
    ...to.booking,
    assignments: [...to.booking.assignments, booked],
    version: to.booking.version + 1,
    updatedAt: at,
    updatedBy: actorId,
  });
}

/** The original's minutes leave their week and the walk-in's join theirs (R-HRS-073). */
async function moveMinutes(
  tx: TxScope['tx'],
  m: Pick<Move, 'from' | 'to' | 'booked' | 'slotPath'> & { readonly unitId: string },
  deps: Parameters<typeof removeWork>[4],
): Promise<void> {
  const { from, to, booked, slotPath, unitId } = m;
  await removeWork(tx, from.personPath, slotPath, booked.startsAt, deps);
  await addWork(tx, to.personPath, slotPath, unitId, booked.startsAt, booked.minutes, deps);
}

/**
 * Moves an `unconfirmed` slot to the walk-in as `checked_in` in one transaction (P-59,
 * R-HRS-073): the private assignment and both booking records change, the original's minutes
 * leave their week and the walk-in's join theirs (two persons, two ledgers), and the slot,
 * audit entry and event commit together. The original is released with reason `substituted`.
 */
// @rule R-HRS-073
export async function reassignSlot(
  scope: TxScope,
  slotPath: string,
  parties: { readonly originalId: string; readonly walkInId: string; readonly actorId: string },
): Promise<void> {
  const now = nowMs(scope.now);
  const at = iso(now);
  const env = await loadEnv(scope.tx, slotPath);
  const { originalId, walkInId, actorId } = parties;
  if (env.slot.state !== 'unconfirmed' || env.assignment.assigneeId !== originalId)
    throw new BookingError('SLOT_STATE', 'This slot cannot be handed to another worker.');
  const from = await loadBooking(scope.tx, env, originalId, now);
  const to = await loadBooking(scope.tx, env, walkInId, now);
  const booked = bookedOf(from, slotPath);
  moveBooked(scope, { from, to, booked, slotPath, at, actorId });
  scope.tx.set(assignmentPathOf(slotPath), { ...env.assignment, assigneeId: walkInId });
  const found = { slotPath, state: env.slot.state, version: env.slot.version, slot: env.slot };
  moveWorkerSlot(
    scope.tx,
    { ...found, personId: walkInId, startsAt: booked.startsAt },
    'checked_in',
    scope.now,
  );
  const deps = { auditTx: scope.auditTx, now: scope.now, newId: scope.newId, actorId };
  await moveMinutes(scope.tx, { from, to, booked, slotPath, unitId: env.ref.unitId }, deps);
  await writeTrail(deps, env.ref.orgId, {
    actorId,
    action: 'slot.substituted',
    target: slotPath,
    subjectId: walkInId,
    reason: 'substituted',
    after: { state: 'checked_in', minutes: booked.minutes },
    event: {
      type: 'slot.substituted',
      payload: { path: slotPath, personId: walkInId, minutes: booked.minutes },
    },
  });
}
