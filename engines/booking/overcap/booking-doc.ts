import type { BookingDoc } from '../types';
import { iso } from '../validate';
import { isLive } from './timing';
import type { PendingRef } from './types';

/** The references that still hold a slot: one past its expiry reads as expired (R-HRS-057). */
export const livePending = (b: BookingDoc, now: number): PendingRef[] =>
  b.pending.filter((r) => isLive(r.expiresAt, now));

/**
 * The booking record without references that no longer hold anything: a request that ran out
 * leaves its reference behind until the worker's record is next written, and it must never be
 * mistaken for a kept slot (T-49 (1)). A kept slot of an admin move is the only record of that
 * assignment, so it stays until its request ends (the sweep or the next lookup ends it).
 */
export function withoutStale(b: BookingDoc, now: number): BookingDoc {
  const pending = b.pending.filter((r) => r.origin === 'event_moved' || isLive(r.expiresAt, now));
  return pending.length === b.pending.length ? b : { ...b, pending };
}

/** The kept slot of an admin move on this slot, if any; never a request that only holds a slot. */
export const keptWaiting = (b: BookingDoc, slotPath: string): PendingRef | undefined =>
  b.pending.find((r) => r.slotPath === slotPath && r.origin === 'event_moved');

/**
 * The references that count for caps and time conflicts: a request that is open, and a kept slot of
 * an admin move until its request ends, even after its expiry has passed (T-53 (2)).
 */
export const countedPending = (b: BookingDoc, now: number): PendingRef[] =>
  b.pending.filter((r) => r.origin === 'event_moved' || isLive(r.expiresAt, now));

/** The booking record with one reference added; references that hold nothing are dropped on the way. */
export function withPending(b: BookingDoc, ref: PendingRef, now: number, actor: string) {
  return {
    ...b,
    pending: [...withoutStale(b, now).pending, ref],
    version: b.version + 1,
    updatedAt: iso(now),
    updatedBy: actor,
  };
}

export function withoutPending(b: BookingDoc, requestPath: string, now: number, actor: string) {
  return {
    ...b,
    pending: b.pending.filter((r) => r.requestPath !== requestPath),
    version: b.version + 1,
    updatedAt: iso(now),
    updatedBy: actor,
  };
}
