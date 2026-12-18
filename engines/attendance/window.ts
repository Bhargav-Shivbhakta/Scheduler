import type { BookingTx } from '../booking';
import { AttendanceError, recordInvalid } from './errors';
import type { EventInfo } from './load';
import type { EventRef } from './paths';
import { unitPathOf } from './paths';
import { asRecord, instantOf, isId, iso } from './validate';

/** `open` until the close-out job settles the event: `closed` (check-in ran) or `not_run`. */
export type WindowState = 'open' | 'closed' | 'not_run';
const STATES: readonly string[] = ['open', 'closed', 'not_run'];

/**
 * `orgs/{o}/units/{u}/checkinWindows/{eventId}`: the event's check-in window (P-56). Times are
 * ISO strings of UTC instants. `firstCodeShownAt` is the earliest code view for any worker, so a
 * late arrival is judged against the event, not against that worker's own first view (R-CHK-035).
 * Written only by Attendance; `updatedBy` is always `system` (checklist 15).
 */
export interface WindowDoc {
  readonly eventId: string;
  readonly unitId: string;
  readonly opensAt: string;
  readonly closesAt: string;
  readonly extended: boolean;
  readonly extendedAt: string | null;
  readonly firstCodeShownAt: string | null;
  readonly firstHostConfirmAt: string | null;
  readonly state: WindowState;
  readonly openNotified: boolean;
  readonly hostIds: readonly string[];
  readonly updatedAt: string;
  readonly updatedBy: 'system';
}

export const windowPathOf = (ref: Pick<EventRef, 'orgId' | 'unitId' | 'eventId'>): string =>
  `${unitPathOf(ref)}/checkinWindows/${ref.eventId}`;

/** A fresh window: opens 15 minutes before the start, closes at `min(start + 10, end)`. */
export function newWindow(ref: EventRef, e: EventInfo, at: number): WindowDoc {
  return {
    eventId: ref.eventId,
    unitId: ref.unitId,
    opensAt: iso(e.opensAt),
    closesAt: iso(e.baseClosesAt),
    extended: false,
    extendedAt: null,
    firstCodeShownAt: null,
    firstHostConfirmAt: null,
    state: 'open',
    openNotified: false,
    hostIds: [...e.hostIds],
    updatedAt: iso(at),
    updatedBy: 'system',
  };
}

const orNull = (v: unknown): boolean => v === null || instantOf(v) !== undefined;

/** The stored window, validated field by field; anything odd fails closed (RECORD_INVALID). */
export function parseWindow(raw: unknown, ref: EventRef): WindowDoc {
  const w = asRecord(raw);
  const ok =
    w !== undefined &&
    w['eventId'] === ref.eventId &&
    w['unitId'] === ref.unitId &&
    instantOf(w['opensAt']) !== undefined &&
    instantOf(w['closesAt']) !== undefined &&
    typeof w['extended'] === 'boolean' &&
    orNull(w['extendedAt']) &&
    orNull(w['firstCodeShownAt']) &&
    orNull(w['firstHostConfirmAt']) &&
    STATES.includes(w['state'] as string) &&
    typeof w['openNotified'] === 'boolean' &&
    Array.isArray(w['hostIds']) &&
    w['hostIds'].every(isId) &&
    instantOf(w['updatedAt']) !== undefined;
  if (!ok) throw recordInvalid('check-in window');
  return raw as WindowDoc;
}

export interface LoadedWindow {
  readonly doc: WindowDoc;
  /** False when no document exists yet and `doc` is the computed default. */
  readonly stored: boolean;
}

/** The event's window, or the default it would start with; nothing is written here. */
export async function loadWindow(
  tx: Pick<BookingTx, 'get'>,
  ref: EventRef,
  event: EventInfo,
  now: number,
): Promise<LoadedWindow> {
  const raw = await tx.get<unknown>(windowPathOf(ref));
  if (raw === undefined) return { doc: newWindow(ref, event, now), stored: false };
  return { doc: parseWindow(raw, ref), stored: true };
}

export type Phase = 'before' | 'open' | 'closed';

/** Where `now` is: opening is inclusive, closing is exclusive with no grace (R-CHK-030). */
export function phaseOf(w: WindowDoc, now: number): Phase {
  if (now < Date.parse(w.opensAt)) return 'before';
  return now < Date.parse(w.closesAt) ? 'open' : 'closed';
}

/** Throws the typed refusal for a moment outside the window (T3-002 codes). */
// @rule R-CHK-030
export function requireOpen(w: WindowDoc, now: number): void {
  const phase = phaseOf(w, now);
  if (phase === 'before')
    throw new AttendanceError('CHECKIN_NOT_OPEN', 'Check-in has not opened yet.');
  if (phase === 'closed') throw new AttendanceError('CHECKIN_CLOSED', 'Check-in has closed.');
}

/** What the window read returns to hosts and assignees of the event (T3-002). */
export interface WindowView {
  readonly opensAt: string;
  readonly closesAt: string;
  readonly extended: boolean;
  readonly state: WindowState;
  readonly serverNow: string;
}

export const viewOf = (w: WindowDoc, now: number): WindowView => ({
  opensAt: w.opensAt,
  closesAt: w.closesAt,
  extended: w.extended,
  state: w.state,
  serverNow: iso(now),
});
