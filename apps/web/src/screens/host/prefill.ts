import type { HostOffering } from '../../api/types';
import { minuteToClock, zonedToUtc } from '../../time';

const DAY = 86_400_000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The calendar day ("2027-03-14") of an instant in the organization's zone. */
export const dayOf = (ms: number, tz: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));

const weekdayOf = (ms: number, tz: string): number =>
  WEEKDAYS.indexOf(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(ms)),
  ) + 1;

export const hhmm = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

export interface Draft {
  readonly date: string;
  readonly start: string;
  readonly end: string;
}

/**
 * The exam's start and end as UTC instants, from wall-clock entries in the organization's zone.
 * An end at or before the start means the next day (an exam across midnight).
 */
export function instantsOf(
  d: Draft,
  tz: string,
): { readonly startsAt: string; readonly endsAt: string } {
  const startsAt = zonedToUtc(d.date, d.start, tz);
  const sameDay = zonedToUtc(d.date, d.end, tz);
  const nextDay = zonedToUtc(dayOf(Date.parse(startsAt) + DAY, tz), d.end, tz);
  return { startsAt, endsAt: d.end > d.start ? sameDay : nextDay };
}

/**
 * Pre-fills a new exam from the class meeting (plan, S8): the next meeting at least 8 days out,
 * so the exam is still open for changes, at the meeting's own times.
 */
export function prefillFrom(o: HostOffering, now: number, tz: string): Draft {
  for (let i = 8; i < 16; i += 1) {
    const at = now + i * DAY;
    if (weekdayOf(at, tz) === o.meeting.weekday)
      return {
        date: dayOf(at, tz),
        start: hhmm(o.meeting.startMinute),
        end: hhmm(o.meeting.endMinute),
      };
  }
  return {
    date: dayOf(now + 8 * DAY, tz),
    start: hhmm(o.meeting.startMinute),
    end: hhmm(o.meeting.endMinute),
  };
}

/** An existing exam's entries, read back in the organization's zone. */
export function draftOf(startsAt: string, endsAt: string, tz: string): Draft {
  const clock = (iso: string) => {
    const p = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));
    return p;
  };
  return { date: dayOf(Date.parse(startsAt), tz), start: clock(startsAt), end: clock(endsAt) };
}

export { minuteToClock };
