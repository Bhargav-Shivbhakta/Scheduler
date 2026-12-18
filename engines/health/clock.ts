import { invalidInput } from './errors';

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: unknown): Intl.DateTimeFormat {
  if (typeof timeZone !== 'string' || timeZone.trim() === '')
    throw invalidInput('A time zone is required.');
  let f = cache.get(timeZone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      throw invalidInput('The time zone is not valid.');
    }
    cache.set(timeZone, f);
  }
  return f;
}

export interface LocalTime {
  /** `YYYY-MM-DD` on the organization's wall clock. */
  readonly date: string;
  readonly hour: number;
  readonly minute: number;
}

/** An instant as the organization's wall clock shows it; the zone is required, never defaulted. */
export function localTime(instant: number, timeZone: unknown): LocalTime {
  if (!Number.isSafeInteger(instant) || Number.isNaN(new Date(instant).getTime()))
    throw invalidInput('The instant is not valid.');
  const p = new Map(
    formatter(timeZone)
      .formatToParts(new Date(instant))
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.get('year')}-${p.get('month')}-${p.get('day')}`,
    hour: Number(p.get('hour')),
    minute: Number(p.get('minute')),
  };
}
