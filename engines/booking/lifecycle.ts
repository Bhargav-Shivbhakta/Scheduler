import { BookingError } from './errors';
import type { SlotState } from './types';

/** Every allowed move of a slot's state (design pack diagram; the only table, R-EXM-041). */
export const TRANSITIONS: Readonly<Record<SlotState, readonly SlotState[]>> = {
  closed: ['open', 'cancelled'],
  open: ['assigned', 'cancelled'],
  assigned: ['open', 'checked_in', 'no_show', 'unconfirmed', 'cancelled'],
  // `checked_in` goes back only through a host's undo within 10 s (P-54): to `assigned` inside the
  // window, to `no_show` after the close, or to `unconfirmed` where it came from.
  checked_in: ['completed', 'assigned', 'no_show', 'unconfirmed'],
  completed: [],
  // A worker who was there is moved back by a host's confirmation or an admin's correction.
  no_show: ['checked_in', 'unconfirmed'],
  // Check-in did not run, or a walk-in waits for a decision (P-57, P-59). Never a drop or a cancel.
  unconfirmed: ['checked_in', 'no_show'],
  cancelled: [],
};

// @rule R-EXM-041
export function canTransition(from: SlotState, to: SlotState): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Throws SLOT_STATE for a move that is not in the table; nothing is written by the caller. */
// @rule R-EXM-041
export function requireTransition(from: SlotState, to: SlotState): void {
  if (!canTransition(from, to))
    throw new BookingError('SLOT_STATE', 'This slot cannot move to that state.');
}
