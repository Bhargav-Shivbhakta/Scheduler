import { BookingError } from './errors';
import type { SlotState } from './types';

/** Every allowed move of a slot's state (design pack diagram; the only table, R-EXM-025). */
export const TRANSITIONS: Readonly<Record<SlotState, readonly SlotState[]>> = {
  closed: ['open', 'cancelled'],
  open: ['assigned', 'cancelled'],
  assigned: ['open', 'checked_in', 'no_show', 'cancelled'],
  checked_in: ['completed'],
  completed: [],
  // A worker who was there is moved back by a host's confirmation or an admin's correction.
  no_show: ['checked_in'],
  cancelled: [],
};

// @rule R-EXM-025
export function canTransition(from: SlotState, to: SlotState): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Throws SLOT_STATE for a move that is not in the table; nothing is written by the caller. */
// @rule R-EXM-025
export function requireTransition(from: SlotState, to: SlotState): void {
  if (!canTransition(from, to))
    throw new BookingError('SLOT_STATE', 'This slot cannot move to that state.');
}
