import type { BookingTx } from '../booking';
import { invalidInput, recordInvalid } from './errors';
import { policyPathOf } from './paths';
import type { EventRef } from './paths';
import { CLOSE_OUT_DELAY_MS, CONFIRM_WINDOW_MS } from './types';
import { asRecord, instantOf, isId } from './validate';

const STATUSES = ['scheduled', 'locked', 'changing', 'cancelled', 'completed'];
type Tx = Pick<BookingTx, 'get'>;

/** The event fields Attendance reads. Times are epoch milliseconds. */
export interface EventInfo {
  readonly status: string;
  readonly hostIds: readonly string[];
  readonly startsAt: number;
  readonly endsAt: number;
  /** `startsAt` minus the unit's check-in window. */
  readonly opensAt: number;
}

/**
 * The event and the unit's check-in window. A missing or malformed event, window or copy of the
 * unit fails closed (nothing is defaulted).
 */
export async function loadEvent(tx: Tx, ref: EventRef, eventPath: string): Promise<EventInfo> {
  const e = asRecord(await tx.get<unknown>(eventPath));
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
  const minutes = asRecord(await tx.get<unknown>(policyPathOf(ref)))?.['checkInWindow'];
  if (typeof minutes !== 'number' || !Number.isSafeInteger(minutes) || minutes < 0)
    throw recordInvalid('unit policy');
  return {
    status: e['status'] as string,
    hostIds: hosts as string[],
    startsAt: starts,
    endsAt: ends,
    opensAt: starts - minutes * 60_000,
  };
}

/** Codes are shown and accepted from `opensAt` until the event ends (R-CHK-001, R-CHK-002). */
export const codeWindowOpen = (e: EventInfo, now: number): boolean =>
  e.status === 'locked' && e.opensAt <= now && now < e.endsAt;

/** A host may mark a worker present from `opensAt` until 24 hours after the end (legal T11-1). */
export const confirmWindowOpen = (e: EventInfo, now: number): boolean =>
  (e.status === 'locked' || e.status === 'completed') &&
  e.opensAt <= now &&
  now < e.endsAt + CONFIRM_WINDOW_MS;

/** The close-out job may record a missing check-in 15 minutes after the end. */
export const closeOutDue = (e: EventInfo, now: number): boolean =>
  now >= e.endsAt + CLOSE_OUT_DELAY_MS;
