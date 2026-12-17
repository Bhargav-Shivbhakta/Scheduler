import { invalidInput } from './errors';

const formatters = new Map<string, Intl.DateTimeFormat>();

/** An explicit IANA zone; an empty or unknown one is INVALID_INPUT and never falls back to the process zone. */
function formatterFor(zone: string): Intl.DateTimeFormat {
  if (typeof zone !== 'string' || zone.trim() === '')
    throw invalidInput('The organization time zone is not set.');
  let f = formatters.get(zone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      throw invalidInput('The organization time zone is not valid.');
    }
    formatters.set(zone, f);
  }
  return f;
}

function parts(instant: number, zone: string) {
  const out = new Map<string, number>();
  for (const p of formatterFor(zone).formatToParts(new Date(instant)))
    out.set(p.type, Number(p.value));
  const get = (k: string) => out.get(k) as number;
  return {
    y: get('year'),
    mo: get('month'),
    d: get('day'),
    minute: get('hour') * 60 + get('minute'),
  };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** The calendar date `YYYY-MM-DD` of an instant in the zone. */
export function localDateKey(instant: number, zone: string): string {
  if (!Number.isSafeInteger(instant)) throw invalidInput('The instant is not valid.');
  const p = parts(instant, zone);
  return `${pad(p.y, 4)}-${pad(p.mo)}-${pad(p.d)}`;
}

function offsetAt(instant: number, zone: string): number {
  const whole = Math.floor(instant / 60_000) * 60_000;
  const p = parts(whole, zone);
  return Date.UTC(p.y, p.mo - 1, p.d) + p.minute * 60_000 - whole;
}

/**
 * The UTC instant of a local date and minute of day (1440 is the next local midnight). Works out
 * the offset from IANA rules, so 2027-03-14 is 23 hours long and 2027-11-07 is 25 (P-56 (5)).
 */
export function zonedToUtc(date: string, minuteOfDay: number, zone: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d) + minuteOfDay * 60_000;
  const first = guess - offsetAt(guess, zone);
  return guess - offsetAt(first, zone);
}

/** The date `n` days after a `YYYY-MM-DD` date. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
