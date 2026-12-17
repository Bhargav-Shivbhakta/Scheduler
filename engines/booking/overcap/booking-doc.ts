import type { BookingDoc } from '../types';
import { iso } from '../validate';
import { isLive } from './timing';
import type { PendingRef } from './types';

/** The references that still hold a slot: one past its expiry reads as expired (R-HRS-057). */
export const livePending = (b: BookingDoc, now: number): PendingRef[] =>
  b.pending.filter((r) => isLive(r.expiresAt, now));

/** The booking record with one reference added; expired ones are dropped on the way. */
export function withPending(b: BookingDoc, ref: PendingRef, now: number, actor: string) {
  return {
    ...b,
    pending: [...livePending(b, now), ref],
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
