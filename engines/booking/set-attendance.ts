import { excludeWork, includeWork } from '../hours';
import { BookingError, invalidInput, recordInvalid } from './errors';
import { parseAssignment, parseBooking, parseSlot } from './docs';
import { requireTransition } from './lifecycle';
import {
  assignmentPathOf,
  bookingPathOf,
  parseEventPath,
  personPathOf,
  slotsOf,
  unitPathOf,
} from './paths';
import type { BookingTx, TxScope } from './ports';
import type { SlotDoc, SlotState } from './types';
import { MAX_ATTENDANCE_SLOTS } from './types';
import { asRecord, isId, iso, nowMs, requireId } from './validate';

/** The states Attendance may move a slot to (the lifecycle table says from where, R-EXM-041). */
export type AttendanceState = 'checked_in' | 'no_show' | 'unconfirmed' | 'assigned';

/** One worker's slot in one event, as Attendance needs it. */
export interface WorkerSlot {
  readonly slotPath: string;
  readonly state: SlotState;
  readonly version: number;
  readonly slot: SlotDoc;
  readonly personId: string;
  /** The start the worker's booking relied on (epoch ms): the ledger week of the slot's minutes. */
  readonly startsAt: number;
}

/**
 * Finds the slot a worker holds in one event, by the worker's own booking record (no other
 * worker's document is read) and checks the slot's private assignment names the same worker.
 * Read-only. Returns undefined when the worker holds no slot there.
 */
export async function findWorkerSlot(
  tx: Pick<BookingTx, 'get'>,
  eventPath: string,
  personId: string,
): Promise<WorkerSlot | undefined> {
  const ref = parseEventPath(eventPath);
  const pid = requireId(personId, 'person');
  const event = asRecord(await tx.get<unknown>(eventPath));
  if (event === undefined || !isId(event['offeringId']))
    throw invalidInput('This event does not exist.');
  const offering = asRecord(
    await tx.get<unknown>(`${unitPathOf(ref.orgId, ref.unitId)}/offerings/${event['offeringId']}`),
  );
  if (offering === undefined || !isId(offering['termId'])) throw recordInvalid('offering');
  const raw = await tx.get<unknown>(bookingPathOf(ref.orgId, pid, offering['termId']));
  if (raw === undefined)
    throw new BookingError('BOOKING_RECORD_MISSING', 'This worker has no booking record yet.');
  const booked = parseBooking(raw).assignments.find(
    (a) => a.unitId === ref.unitId && a.eventId === ref.eventId,
  );
  if (booked === undefined) return undefined;
  const slot = parseSlot(await tx.get<unknown>(booked.slotPath));
  const holder = parseAssignment(await tx.get<unknown>(assignmentPathOf(booked.slotPath)));
  if (holder.assigneeId !== pid) return undefined;
  const { slotPath } = booked;
  return {
    slotPath,
    state: slot.state,
    version: slot.version,
    slot,
    personId: pid,
    startsAt: booked.startsAt,
  };
}

/**
 * Moves a slot found by `findWorkerSlot` through the lifecycle table (R-EXM-041), bumping its
 * version; the public slot never names a person (R-SEC-052). A slot already in the target state
 * is left alone (`changed: false`). It touches no ledger; Attendance uses `settleWorkerSlot`.
 */
// @rule R-EXM-041
export function moveWorkerSlot(
  tx: Pick<BookingTx, 'set'>,
  found: WorkerSlot,
  to: AttendanceState,
  now: () => Date,
): { readonly state: SlotState; readonly version: number; readonly changed: boolean } {
  if (found.state === to) return { state: to, version: found.version, changed: false };
  requireTransition(found.state, to);
  const slot: SlotDoc = {
    ...found.slot,
    state: to,
    held: false,
    version: found.version + 1,
    updatedAt: iso(nowMs(now)),
    updatedBy: 'system',
  };
  tx.set(found.slotPath, slot);
  return { state: to, version: slot.version, changed: true };
}

/**
 * `moveWorkerSlot` plus the ledger, in the same transaction (P-52, R-HRS-071): a move into
 * `no_show` takes the slot's minutes out of the week, and a move out of `no_show` puts them back
 * (over a limit it flags the week; Hours says so). Both calls are idempotent.
 */
// @rule R-HRS-071
export async function settleWorkerSlot(
  scope: TxScope,
  found: WorkerSlot,
  to: AttendanceState,
  actorId: string,
): Promise<{ readonly state: SlotState; readonly version: number; readonly changed: boolean }> {
  const moved = moveWorkerSlot(scope.tx, found, to, scope.now);
  if (!moved.changed) return moved;
  const ref = parseEventPath(found.slotPath.replace(/\/slots\/[^/]+$/, ''));
  const person = personPathOf(ref.orgId, found.personId);
  const deps = { auditTx: scope.auditTx, now: scope.now, newId: scope.newId, actorId };
  if (to === 'no_show') await excludeWork(scope.tx, person, found.slotPath, found.startsAt, deps);
  else if (found.state === 'no_show')
    await includeWork(scope.tx, person, found.slotPath, found.startsAt, deps);
  return moved;
}

/**
 * Sets `checkInClosesAt` on every slot of an event in the caller's transaction (the one 10-minute
 * extension, P-56). More than 100 slots is RECORD_INVALID. The public slot carries no person.
 */
// @rule R-CHK-031
export async function setCheckInClose(
  tx: Pick<BookingTx, 'list' | 'set'>,
  eventPath: string,
  closesAt: string,
  now: () => Date,
): Promise<number> {
  parseEventPath(eventPath);
  const rows = await tx.list<unknown>(slotsOf(eventPath));
  if (rows.length > MAX_ATTENDANCE_SLOTS) throw recordInvalid('event');
  const at = iso(nowMs(now));
  for (const row of rows) {
    const slot = parseSlot(row.data);
    tx.set(`${slotsOf(eventPath)}/${row.id}`, {
      ...slot,
      checkInClosesAt: closesAt,
      version: slot.version + 1,
      updatedAt: at,
      updatedBy: 'system',
    });
  }
  return rows.length;
}
