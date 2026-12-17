import { findWorkerSlot, isBookingError } from '../booking';
import type { BookingTx, WorkerSlot } from '../booking';
import { AttendanceError, recordInvalid } from './errors';
import { checkinPathOf } from './paths';
import type { EventRef } from './paths';
import { parseCheckin } from './docs';
import type { CheckinDoc } from './types';

/** The slot the person holds in the event; a person with no booking record holds none. */
export async function findSlot(
  tx: Pick<BookingTx, 'get'>,
  eventPath: string,
  personId: string,
): Promise<WorkerSlot | undefined> {
  try {
    return await findWorkerSlot(tx, eventPath, personId);
  } catch (error) {
    if (isBookingError(error) && error.code === 'BOOKING_RECORD_MISSING') return undefined;
    throw error;
  }
}

/** The slot the person holds in the event, or NOT_ASSIGNED (R-CHK-012). */
export async function requireAssigned(
  tx: Pick<BookingTx, 'get'>,
  eventPath: string,
  personId: string,
): Promise<WorkerSlot> {
  const found = await findSlot(tx, eventPath, personId);
  if (found === undefined)
    throw new AttendanceError('NOT_ASSIGNED', 'This person holds no slot in this event.');
  return found;
}

/** The stored check-in of one person in one event, or undefined; its copies must match its path. */
export async function loadCheckin(
  tx: Pick<BookingTx, 'get'>,
  ref: EventRef,
  personId: string,
): Promise<CheckinDoc | undefined> {
  const raw = await tx.get<unknown>(checkinPathOf(ref, personId));
  if (raw === undefined) return undefined;
  const doc = parseCheckin(raw);
  if (doc.eventId !== ref.eventId || doc.personId !== personId || doc.unitId !== ref.unitId)
    throw recordInvalid('check-in');
  return doc;
}
