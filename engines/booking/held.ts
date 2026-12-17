import { recordInvalid } from './errors';
import type { BookingState, Env } from './load';
import type { BookedSlot } from './types';

/** The caller already holds this slot (assigned or checked in to them). */
export const holdsSlot = (env: Env, pid: string): boolean =>
  env.assignment.assigneeId === pid && isTaken(env);

export const isTaken = (env: Env): boolean => ['assigned', 'checked_in'].includes(env.slot.state);

/** The worker who holds a taken slot; a taken slot with no assignee is a broken record. */
export function assigneeOf(env: Env): string {
  if (env.assignment.assigneeId === null) throw recordInvalid('assignment');
  return env.assignment.assigneeId;
}

export function bookedOf(p: BookingState, slotPath: string): BookedSlot {
  const booked = p.booking.assignments.find((a) => a.slotPath === slotPath);
  if (booked === undefined) throw recordInvalid('booking');
  return booked;
}

/** Minutes between now and the start the worker relied on (never negative). */
export const noticeOf = (booked: BookedSlot, now: number): number =>
  Math.max(0, Math.floor((booked.startsAt - now) / 60_000));

export type SlotOutcome = 'released' | 'moved' | 'kept' | 'requested' | 'skipped';
