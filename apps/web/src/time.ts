/** Times are UTC everywhere; they are shown in the organization's time zone (CLAUDE.md). */

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${tz}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (f === undefined) {
    f = new Intl.DateTimeFormat('en-US', { ...options, timeZone: tz });
    cache.set(key, f);
  }
  return f;
}

/** Newer ICU puts a narrow no-break space before AM and PM; copy uses a plain space. */
const plain = (text: string): string => text.replace(/[\u202f\u00a0]/g, ' ');

const part = (parts: Intl.DateTimeFormatPart[], type: string): string =>
  plain(parts.find((p) => p.type === type)?.value ?? '');

const clock = (iso: string, tz: string) =>
  formatter(tz, { hour: 'numeric', minute: '2-digit' }).formatToParts(new Date(iso));

const clockText = (iso: string, tz: string): string =>
  plain(
    clock(iso, tz)
      .map((p) => p.value)
      .join(''),
  );

const dayLabel = (iso: string, tz: string): string =>
  formatter(tz, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(iso));

/** The zone's short name at that instant: "PST" in winter, "PDT" in summer (decision P-56). */
export function zoneAbbr(iso: string, tz: string): string {
  const parts = formatter(tz, { timeZoneName: 'short' }).formatToParts(new Date(iso));
  return plain(parts.find((p) => p.type === 'timeZoneName')?.value ?? tz);
}

/** The zone this device is set to. Only the second "your time" line uses it. */
export const deviceZone = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** "Tue, Dec 16, 9:00 AM PST": every time is shown in the organization's zone, with its name. */
export function formatDateTime(iso: string, tz: string): string {
  return `${dayLabel(iso, tz)}, ${clockText(iso, tz)} ${zoneAbbr(iso, tz)}`;
}

export function formatTime(iso: string, tz: string): string {
  return `${clockText(iso, tz)} ${zoneAbbr(iso, tz)}`;
}

/** "Tue, Dec 16, 9:00 to 11:00 AM", or both meridiems when they differ (no zone name). */
function plainRange(startIso: string, endIso: string, tz: string): string {
  const a = clock(startIso, tz);
  const b = clock(endIso, tz);
  const am = (p: Intl.DateTimeFormatPart[]) => part(p, 'dayPeriod');
  const hm = (p: Intl.DateTimeFormatPart[]) => `${part(p, 'hour')}:${part(p, 'minute')}`;
  const nextDay =
    dayLabel(startIso, tz) === dayLabel(endIso, tz) ? '' : `${dayLabel(endIso, tz)}, `;
  const start = am(a) === am(b) && nextDay === '' ? hm(a) : `${hm(a)} ${am(a)}`;
  return `${dayLabel(startIso, tz)}, ${start} to ${nextDay}${hm(b)} ${am(b)}`;
}

/**
 * "Tue, Dec 16, 9:00 to 11:00 AM PST". When the clocks change inside the range the start carries
 * its own name: "Sun, Mar 8, 1:30 AM PST to 3:30 AM PDT".
 */
export function formatRange(startIso: string, endIso: string, tz: string): string {
  const from = zoneAbbr(startIso, tz);
  const to = zoneAbbr(endIso, tz);
  if (from === to) return `${plainRange(startIso, endIso, tz)} ${to}`;
  const a = clock(startIso, tz);
  const b = clock(endIso, tz);
  const full = (p: Intl.DateTimeFormatPart[]) =>
    `${part(p, 'hour')}:${part(p, 'minute')} ${part(p, 'dayPeriod')}`;
  const nextDay =
    dayLabel(startIso, tz) === dayLabel(endIso, tz) ? '' : `${dayLabel(endIso, tz)}, `;
  return `${dayLabel(startIso, tz)}, ${full(a)} ${from} to ${nextDay}${full(b)} ${to}`;
}

/**
 * The second line for a person whose device is set to another zone: the same range on the
 * device's clock, or undefined when the device shows the same time as the organization.
 */
export function deviceRange(
  startIso: string,
  endIso: string,
  orgTz: string,
  device: string = deviceZone(),
): string | undefined {
  const same = (iso: string) => clockText(iso, device) === clockText(iso, orgTz);
  const sameDay = (iso: string) => dayLabel(iso, device) === dayLabel(iso, orgTz);
  if (same(startIso) && same(endIso) && sameDay(startIso)) return undefined;
  return plainRange(startIso, endIso, device);
}

export function formatDate(iso: string, tz: string): string {
  return formatter(tz, { month: 'short', day: 'numeric' }).format(new Date(iso));
}

/** "20 hours", "1 hour", "13 hours 30 minutes". Durations are whole minutes. */
export function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = `${h} ${h === 1 ? 'hour' : 'hours'}`;
  if (m === 0) return hours;
  return h === 0 ? `${m} minutes` : `${hours} ${m} minutes`;
}

/** The zone's offset from UTC, in minutes, at that instant. */
export function offsetMinutes(utcMs: number, tz: string): number {
  const p = formatter(tz, {
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const n = (t: string) => Number(part(p, t));
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60_000);
}

/** Converts a wall-clock date ("2026-12-16") and time ("09:30") in `tz` to a UTC ISO string. */
export function zonedToUtc(date: string, time: string, tz: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const wall = Date.UTC(y ?? 0, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0);
  let utc = wall - offsetMinutes(wall, tz) * 60_000;
  utc = wall - offsetMinutes(utc, tz) * 60_000;
  return new Date(utc).toISOString();
}

export function toMinuteOfDay(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minuteToClock(minute: number): string {
  const iso = new Date(Date.UTC(2000, 0, 1, 0, minute)).toISOString();
  return clockText(iso, 'UTC');
}

const day24 = (iso: string, tz: string): string => {
  const p = formatter(tz, { weekday: 'short', month: 'short', day: 'numeric' }).formatToParts(
    new Date(iso),
  );
  return `${part(p, 'weekday')} ${part(p, 'month')} ${part(p, 'day')}`;
};

const clock24 = (iso: string, tz: string): string => {
  const p = formatter(tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(
    new Date(iso),
  );
  return `${part(p, 'hour')}:${part(p, 'minute')}`;
};

/**
 * "Thu Dec 18 (scheduled 10:00–11:50 PST)": scheduled times only, never minutes (T-52), always
 * the organization's zone (Legal round 4). Over midnight the end names its day; across a clock
 * change each end names its own zone ("01:30 PST–03:30 PDT"). Same format as the Reporting engine.
 */
export function formatPunchWhen(startIso: string, endIso: string, tz: string): string {
  const sameDay = day24(startIso, tz) === day24(endIso, tz);
  const end = sameDay ? clock24(endIso, tz) : `${day24(endIso, tz)}, ${clock24(endIso, tz)}`;
  const [from, to] = [zoneAbbr(startIso, tz), zoneAbbr(endIso, tz)];
  const start = clock24(startIso, tz);
  const range = from === to ? `${start}\u2013${end} ${to}` : `${start} ${from}\u2013${end} ${to}`;
  return `${day24(startIso, tz)} (scheduled ${range})`;
}

/**
 * One instant on this device's clock ("8:00 AM"), or undefined when the device reads the same
 * clock time and day as the organization (P-56). It is the second "your time" line for a single
 * moment such as when check-in closes.
 */
export function deviceClock(
  iso: string,
  orgTz: string,
  device: string = deviceZone(),
): string | undefined {
  const same = clockText(iso, device) === clockText(iso, orgTz);
  return same && dayLabel(iso, device) === dayLabel(iso, orgTz)
    ? undefined
    : clockText(iso, device);
}
