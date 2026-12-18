import { useEffect, useState } from 'react';
import { fmt, S } from '../../copy';
import { formatDateTime, zoneAbbr, zonedToUtc } from '../../time';

/** "Due in 3 h" or "Due in 20 min", from the server-corrected clock (P-56 (5)); a past time is the caller's case. */
// @rule R-UX-086
export function dueIn(expiresAt: string, now: number): string {
  const ms = Date.parse(expiresAt) - now;
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return fmt(S.admin.overcap.dueMin, { n: minutes });
  return fmt(S.admin.overcap.due, { n: Math.floor(minutes / 60) });
}

/** Hours as a plain number for a sentence that already says "hours": 13, or 13.5. */
export function hoursNumber(minutes: number): string {
  return String(Math.round((minutes / 60) * 100) / 100);
}

/** A calendar date (`2026-12-14`) as words, with no time zone shift. */
export function calendarDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** Re-draws a screen every `ms` so a time that passes while it is open is noticed (a request that expires). */
export function useTick(ms = 15_000): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

/** "Past due" once the due time has gone; nothing is decided for the coordinator (P-63, T-69). */
// @rule R-UX-086
export function dueText(dueAt: string | null, now: number, tz: string): string | null {
  if (dueAt === null) return null;
  const text = formatDateTime(dueAt, tz);
  return now >= Date.parse(dueAt)
    ? fmt(S.admin.due.overdue, { date: text })
    : fmt(S.admin.attention.due, { date: text });
}

/** Pending requests, the soonest expiry first, whatever order the server sent them in (R-UX-086). */
// @rule R-UX-086
export const byExpiry = <T extends { readonly expiresAt: string }>(
  rows: readonly T[],
): readonly T[] => [...rows].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt));

/** The zone's short name on a date ("PST", "PDT"): the abbreviation, never the IANA name (L3C). */
export const zoneName = (date: string, tz: string): string =>
  zoneAbbr(zonedToUtc(date, '12:00', tz), tz);

/** Why a decision cannot be made right now, in the order the person needs to hear it. */
export type Blocker = 'expired' | 'loading' | 'offline' | 'busy' | null;

// @rule R-UX-086
export function blockerOf(o: {
  readonly expiresAt: string;
  readonly state: string;
  readonly now: number;
  readonly loading: boolean;
  readonly online: boolean;
  readonly busy: boolean;
}): Blocker {
  if (o.state === 'expired' || o.now >= Date.parse(o.expiresAt)) return 'expired';
  if (!o.online) return 'offline';
  if (o.loading) return 'loading';
  return o.busy ? 'busy' : null;
}

/** The sentence that says why the buttons are off; nothing while they are on, and no sentence for a plain save. */
export function blockerText(b: Blocker): string | null {
  if (b === 'expired') return S.admin.overcap.expired;
  if (b === 'offline') return S.admin.state.offline;
  return b === 'loading' ? S.admin.state.waitLoading : null;
}
