import { invalidInput } from './errors';

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  if (typeof timeZone !== 'string' || timeZone.trim() === '')
    throw invalidInput('A time zone is required.');
  let f = cache.get(timeZone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      });
    } catch {
      throw invalidInput('The time zone is not valid.');
    }
    cache.set(timeZone, f);
  }
  return f;
}

export interface LocalClock {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  /** `HH:MM`, 24 hour. */
  readonly time: string;
  /** `Thu Dec 18`. */
  readonly short: string;
  /** The zone's own abbreviation at that instant: `PST`, `PDT`. */
  readonly zone: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** An instant as the organization's wall clock shows it; the zone is required, never defaulted. */
export function localClock(instant: number, timeZone: string): LocalClock {
  if (!Number.isSafeInteger(instant)) throw invalidInput('The instant is not valid.');
  const p = new Map(
    formatter(timeZone)
      .formatToParts(new Date(instant))
      .map((x) => [x.type, x.value]),
  );
  const month = MONTHS.indexOf(p.get('month') as string) + 1;
  const pad = (v: string | number) => String(v).padStart(2, '0');
  return {
    date: `${p.get('year')}-${pad(month)}-${pad(p.get('day') as string)}`,
    time: `${p.get('hour')}:${p.get('minute')}`,
    short: `${p.get('weekday')} ${p.get('month')} ${p.get('day')}`,
    zone: p.get('timeZoneName') as string,
  };
}

/** `2027-01-05 10:00`, as shown in notes. */
export const localStamp = (instant: number, timeZone: string): string => {
  const c = localClock(instant, timeZone);
  return `${c.date} ${c.time}`;
};
