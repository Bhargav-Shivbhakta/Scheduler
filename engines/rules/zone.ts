import { invalidInput } from './errors';
import { MS_PER_MINUTE } from './types';

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * The formatter for an explicit IANA time zone. A missing, empty or invalid zone throws
 * INVALID_INPUT; it never falls back to the process zone.
 */
// @rule R-CLM-027
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  if (typeof timeZone !== 'string' || timeZone.trim() === '') {
    throw invalidInput('A time zone is required.');
  }
  let f = formatters.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      throw invalidInput('The time zone is not valid.');
    }
    formatters.set(timeZone, f);
  }
  return f;
}

export interface LocalParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly minuteOfDay: number;
}

export function localParts(instant: number, timeZone: string): LocalParts {
  if (!Number.isSafeInteger(instant)) throw invalidInput('The instant is not valid.');
  const parts = new Map<string, number>();
  for (const p of formatterFor(timeZone).formatToParts(new Date(instant))) {
    parts.set(p.type, Number(p.value));
  }
  return {
    year: Number(parts.get('year')),
    month: Number(parts.get('month')),
    day: Number(parts.get('day')),
    minuteOfDay: Number(parts.get('hour')) * 60 + Number(parts.get('minute')),
  };
}

/** Local calendar date `YYYY-MM-DD` in the given time zone. */
export function localDateKey(instant: number, timeZone: string): string {
  const { year, month, day } = localParts(instant, timeZone);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Offset (local minus UTC) in ms at an instant. */
function offsetAt(instant: number, timeZone: string): number {
  const whole = Math.floor(instant / 1000) * 1000;
  const p = localParts(whole, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, 0, 0) + p.minuteOfDay * MS_PER_MINUTE;
  return asUtc - Math.floor(whole / MS_PER_MINUTE) * MS_PER_MINUTE;
}

/**
 * UTC instant of a local date and minute-of-day (minute 1440 is the next local midnight).
 * A local time that does not exist (the spring-forward gap, for example 02:30 on the day the
 * clocks jump from 02:00 to 03:00) maps to the same wall time before the jump (01:30), one
 * hour earlier than a forward mapping. Ambiguous times (fall back) map to the first pass.
 */
export function zonedToUtc(dateKey: string, minuteOfDay: number, timeZone: string): number {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d) + minuteOfDay * MS_PER_MINUTE;
  const first = guess - offsetAt(guess, timeZone);
  const second = guess - offsetAt(first, timeZone);
  return second;
}

/** ISO weekday (1 = Monday ... 7 = Sunday) of a `YYYY-MM-DD` date. */
export function isoWeekday(dateKey: string): number {
  const dow = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/** The local date `n` days after a `YYYY-MM-DD` date. */
export function addDays(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
