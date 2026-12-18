import type { BookingTx } from '../booking';
import { invalidInput, recordInvalid } from './errors';
import { policyPathOf } from './paths';
import type { EventRef } from './paths';
import {
  CHECKIN_CLOSE_AFTER_MIN,
  CHECKIN_OPEN_BEFORE_MIN,
  CONFIRM_WINDOW_MS,
  MINUTE_MS,
} from './types';
import { asRecord, instantOf, isId } from './validate';

const STATUSES = ['scheduled', 'locked', 'changing', 'cancelled', 'completed'];
type Tx = Pick<BookingTx, 'get'>;

/** The event fields Attendance reads. Times are epoch milliseconds. */
export interface EventInfo {
  readonly status: string;
  readonly hostIds: readonly string[];
  readonly startsAt: number;
  readonly endsAt: number;
  /** `startsAt` minus 15 minutes (P-56). */
  readonly opensAt: number;
  /** `min(startsAt + 10 minutes, endsAt)` before any extension; the window document may extend it. */
  readonly baseClosesAt: number;
}

/**
 * The event and the unit's check-in window. A missing or malformed event, window or copy of the
 * unit fails closed (nothing is defaulted).
 */
export async function loadEvent(tx: Tx, ref: EventRef, eventPath: string): Promise<EventInfo> {
  const info = parseEvent(await tx.get<unknown>(eventPath), ref);
  const minutes = asRecord(await tx.get<unknown>(policyPathOf(ref)))?.['checkInWindow'];
  // The window is fixed by the product (P-56): any other stored value fails closed (R-CHK-030).
  if (minutes !== CHECKIN_OPEN_BEFORE_MIN) throw recordInvalid('unit policy');
  return info;
}

/** The event record as the window and the host views read it; anything odd fails closed. */
export function parseEvent(raw: unknown, ref: EventRef): EventInfo {
  const e = asRecord(raw);
  if (e === undefined) throw invalidInput('This event does not exist.');
  const starts = instantOf(e['startsAt']);
  const ends = instantOf(e['endsAt']);
  const hosts = e['hostIds'];
  const ok =
    starts !== undefined &&
    ends !== undefined &&
    ends > starts &&
    e['unitId'] === ref.unitId &&
    STATUSES.includes(e['status'] as string) &&
    Array.isArray(hosts) &&
    hosts.every(isId);
  if (!ok) throw recordInvalid('event');
  return {
    status: e['status'] as string,
    hostIds: hosts as string[],
    startsAt: starts,
    endsAt: ends,
    opensAt: starts - CHECKIN_OPEN_BEFORE_MIN * MINUTE_MS,
    baseClosesAt: Math.min(starts + CHECKIN_CLOSE_AFTER_MIN * MINUTE_MS, ends),
  };
}

/** A host may mark a worker present from `opensAt` until 24 hours after the end (legal T11-1). */
export const confirmWindowOpen = (e: EventInfo, now: number): boolean =>
  (e.status === 'locked' || e.status === 'completed') &&
  e.opensAt <= now &&
  now < e.endsAt + CONFIRM_WINDOW_MS;
