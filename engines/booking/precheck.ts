import { API_CODE_FOR_REASON } from '../rules';
import { parseAssignment, parseRequestHold, parseSlot } from './docs';
import { BookingError } from './errors';
import { assignmentPathOf, requestHoldPathOf } from './paths';
import type { BookingTx } from './ports';

/**
 * R-CLM-037: a single-slot claim first reads only the slot and its assignment. A slot that someone
 * already holds, or that is held for someone else, fails here (other states, such as one not yet
 * open, get their precise refusal from the full read), so a losing claim never holds the slot through the
 * full read of events, policies and the person's records. The slot the caller already holds passes
 * (the full path returns it unchanged). The refusals are exactly Rules' own for these cases.
 */
// @rule R-CLM-037
export async function requireOpenAndFree(
  tx: BookingTx,
  slotPath: string,
  pid: string,
  now: number,
  ownHoldOnly = false,
): Promise<void> {
  const slot = parseSlot(await tx.get<unknown>(slotPath));
  const assignment = parseAssignment(await tx.get<unknown>(assignmentPathOf(slotPath)));
  const mine = assignment.assigneeId === pid;
  if (mine && ['assigned', 'checked_in'].includes(slot.state)) return;
  if (['assigned', 'checked_in'].includes(slot.state)) {
    const api = API_CODE_FOR_REASON.SLOT_NOT_OPEN;
    throw new BookingError(api.code, 'This slot cannot be claimed.', api.reason);
  }
  if (slot.state !== 'open') return;
  const heldByOther = assignment.holdBy !== null && assignment.holdBy !== pid;
  const stillHeld = slot.holdUntil === null || Date.parse(slot.holdUntil) > now;
  if (ownHoldOnly && !(assignment.holdBy === pid && stillHeld))
    throw new BookingError('NOT_ELIGIBLE', 'This slot cannot be claimed.', 'NO_OWN_HOLD');
  if (heldByOther && stillHeld) {
    const api = API_CODE_FOR_REASON.HOLD_BY_OTHER;
    throw new BookingError(api.code, 'This slot cannot be claimed.', api.reason);
  }
  const hold = parseRequestHold(await tx.get<unknown>(requestHoldPathOf(slotPath)));
  if (hold !== undefined && hold.until > now) {
    const api = API_CODE_FOR_REASON.HOLD_BY_OTHER;
    throw new BookingError(api.code, 'This slot cannot be claimed.', api.reason);
  }
}
