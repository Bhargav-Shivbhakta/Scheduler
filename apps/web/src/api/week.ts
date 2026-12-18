/** Calendar-date maths for summary weeks (Monday to Sunday, cut at month end, P-50). Dates are `YYYY-MM-DD`. */

const DAY = 86_400_000;
const utc = (date: string): number => Date.parse(`${date}T00:00:00Z`);
const text = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, n: number): string => text(utc(date) + n * DAY);

/** Today's calendar date in the organization's zone, never the device's. */
export function todayIn(ms: number, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

export const mondayOf = (date: string): string => {
  const back = (new Date(utc(date)).getUTCDay() + 6) % 7;
  return addDays(date, -back);
};

/** The ISO week key (`2026-W51`) of the week that holds `date`. */
export function weekKeyOf(date: string): string {
  const thursday = addDays(mondayOf(date), 3);
  const year = Number(thursday.slice(0, 4));
  const first = mondayOf(`${year}-01-04`);
  const n = Math.floor((utc(mondayOf(date)) - utc(first)) / (7 * DAY)) + 1;
  return `${year}-W${String(n).padStart(2, '0')}`;
}

/** The Monday of an ISO week key, or undefined when the week does not exist. */
export function mondayOfKey(key: string): string | undefined {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (m === null) return undefined;
  const monday = addDays(mondayOf(`${m[1]}-01-04`), (Number(m[2]) - 1) * 7);
  return weekKeyOf(monday) === key ? monday : undefined;
}

export interface Part {
  readonly weekKey: string;
  readonly monthKey: string;
  readonly startDate: string;
  readonly endDate: string;
}

/** One part, or two when the week crosses a month end (the 20-hour week is never split). */
export function partsOfWeek(monday: string): readonly Part[] {
  const weekKey = weekKeyOf(monday);
  const end = addDays(monday, 6);
  if (monday.slice(0, 7) === end.slice(0, 7))
    return [{ weekKey, monthKey: monday.slice(0, 7), startDate: monday, endDate: end }];
  const firstOfNext = `${end.slice(0, 7)}-01`;
  return [
    { weekKey, monthKey: monday.slice(0, 7), startDate: monday, endDate: addDays(firstOfNext, -1) },
    { weekKey, monthKey: end.slice(0, 7), startDate: firstOfNext, endDate: end },
  ];
}

/** The last `n` weeks, newest first, starting with the week of `today`. */
export function recentMondays(today: string, n: number): readonly string[] {
  const first = mondayOf(today);
  return Array.from({ length: n }, (_, i) => addDays(first, -7 * i));
}
