import type { Assignee, HostEvent } from '../../api/types';
import { fmt, S } from '../../copy';

const MIN = 60_000;

export type Phase = 'before' | 'open' | 'closed' | 'not_run';

/**
 * Where an exam's check-in stands at `now`, which is the server-corrected clock. The server
 * decides; the screen reads the window's own times, never the exam's start (R-UX-060).
 * `not_run` and `closed` need the server's word, so a stale answer reads `closed` until the
 * next poll says which.
 */
// @rule R-UX-060
export function phaseOf(ev: HostEvent, now: number): Phase {
  if (ev.state === 'cancelled') return 'closed';
  if (now < Date.parse(ev.checkin.opensAt)) return 'before';
  if (now < Date.parse(ev.checkin.closesAt)) return 'open';
  return ev.checkin.state === 'not_run' ? 'not_run' : 'closed';
}

/** Whole minutes to the close, rounded up so the last minute reads "1 min left". */
export function minutesLeft(closesAtIso: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(closesAtIso) - now) / MIN));
}

export function leftText(closesAtIso: string, now: number): string {
  return fmt(S.host.checkin.left, { n: minutesLeft(closesAtIso, now) });
}

/** The exam is on the pinned card: its window is open, or it is awaiting confirmation (S1, S6). */
export function isPinned(ev: HostEvent, now: number): boolean {
  if (ev.state === 'cancelled') return false;
  const phase = phaseOf(ev, now);
  if (phase === 'open') return true;
  if (phase === 'not_run') return now < Date.parse(ev.checkin.confirmBy);
  return phase === 'closed' && now < Date.parse(ev.endsAt);
}

const DAY = 86_400_000;

export interface Groups {
  readonly today: readonly HostEvent[];
  readonly next7: readonly HostEvent[];
}

/** "Today" is the organization's calendar day; the rest of the next 7 days follows. */
export function groupEvents(
  events: readonly HostEvent[],
  now: number,
  sameDay: (a: number, b: number) => boolean,
): Groups {
  const live = events.filter((e) => e.state !== 'cancelled' && Date.parse(e.endsAt) > now);
  const at = (e: HostEvent) => Date.parse(e.startsAt);
  const today = live.filter((e) => sameDay(at(e), now));
  const next7 = live.filter((e) => !sameDay(at(e), now) && at(e) > now && at(e) <= now + 7 * DAY);
  return { today, next7 };
}

/** Everyone is checked in (or covered), so the code screen has nothing left to show. */
export const waiting = (list: readonly Assignee[]): Assignee[] =>
  list.filter((a) => a.status === 'assigned');

/** Mark present is offered for anyone not yet checked in; never for a walk-in already pending. */
export const markable = (a: Assignee): boolean =>
  a.status === 'assigned' || a.status === 'no_check_in' || a.status === 'not_run';

/** The 15-second poll that keeps the check-in card current (S1, small behaviour 2). */
export const POLL_MS = 15_000;
