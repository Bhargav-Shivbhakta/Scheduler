import { BookingError, invalidInput, recordInvalid } from './errors';
import { parseAssignment, parseBooking, parseSlot } from './docs';
import { requireTransition } from './lifecycle';
import { assignmentPathOf, bookingPathOf, parseEventPath, unitPathOf } from './paths';
import type { BookingTx } from './ports';
import type { SlotDoc, SlotState } from './types';
import { asRecord, isId, iso, nowMs, requireId } from './validate';

/** The only two states Attendance may move a slot to. */
export type AttendanceState = 'checked_in' | 'no_show';
type Tx = Pick<BookingTx, 'get' | 'set'>;

/** One worker's slot in one event, as Attendance needs it. */
export interface WorkerSlot {
  readonly slotPath: string;
  readonly state: SlotState;
  readonly version: number;
  readonly slot: SlotDoc;
}

/**
 * Finds the slot a worker holds in one event, by the worker's own booking record (no other
 * worker's document is read) and checks the slot's private assignment names the same worker.
 * Read-only. Returns undefined when the worker holds no slot there.
 */
export async function findWorkerSlot(
  tx: Tx,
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
  return { slotPath: booked.slotPath, state: slot.state, version: slot.version, slot };
}

/**
 * Moves a slot found by `findWorkerSlot` to `checked_in` or `no_show` through the lifecycle
 * table (R-EXM-025), bumping its version; the public slot never names a person (R-SEC-052).
 * A slot already in the target state is left alone (`changed: false`).
 */
// @rule R-EXM-025
export function moveWorkerSlot(
  tx: Tx,
  found: WorkerSlot,
  to: AttendanceState,
  now: () => Date,
): { readonly state: SlotState; readonly version: number; readonly changed: boolean } {
  if (found.state === to) return { state: to, version: found.version, changed: false };
  requireTransition(found.state, to);
  const slot: SlotDoc = {
    ...found.slot,
    state: to,
    holdUntil: null,
    version: found.version + 1,
    updatedAt: iso(nowMs(now)),
    updatedBy: 'system',
  };
  tx.set(found.slotPath, slot);
  return { state: to, version: slot.version, changed: true };
}
