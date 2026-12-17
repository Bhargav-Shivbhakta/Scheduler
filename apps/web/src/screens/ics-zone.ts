import { offsetMinutes, zoneAbbr } from '../time';

/** 20261218T100000, the wall clock in `tz` at that instant (no zone letter: the TZID carries it). */
export function localBasic(iso: string, tz: string): string {
  const ms = Date.parse(iso);
  const shifted = new Date(ms + offsetMinutes(ms, tz) * 60_000).toISOString();
  return shifted.slice(0, 19).replace(/[-:]/g, '');
}

/** +0800, -0800 */
export function offsetText(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${sign}${pad(Math.floor(abs / 60))}${pad(abs % 60)}`;
}

/** The first minute at which the offset differs from the one at `fromMs`, searching up to `toMs`. */
function transitionAfter(fromMs: number, toMs: number, tz: string): number | undefined {
  const start = offsetMinutes(fromMs, tz);
  if (offsetMinutes(toMs, tz) === start) return undefined;
  let lo = fromMs;
  let hi = toMs;
  while (hi - lo > 60_000) {
    const mid = Math.floor((lo + hi) / 2 / 60_000) * 60_000;
    if (offsetMinutes(mid, tz) === start) lo = mid;
    else hi = mid;
  }
  return hi;
}

const isDaylight = (ms: number, tz: string): boolean => {
  const y = new Date(ms).getUTCFullYear();
  const jan = offsetMinutes(Date.UTC(y, 0, 1), tz);
  const jul = offsetMinutes(Date.UTC(y, 6, 1), tz);
  return offsetMinutes(ms, tz) > Math.min(jan, jul);
};

function observance(ms: number, from: number, tz: string, since: string): string[] {
  const kind = isDaylight(ms, tz) ? 'DAYLIGHT' : 'STANDARD';
  return [
    `BEGIN:${kind}`,
    `DTSTART:${since}`,
    `TZOFFSETFROM:${offsetText(from)}`,
    `TZOFFSETTO:${offsetText(offsetMinutes(ms, tz))}`,
    `TZNAME:${zoneAbbr(new Date(ms).toISOString(), tz)}`,
    `END:${kind}`,
  ];
}

/** The onset as the clock read just before it, in the old offset: 20260308T020000. */
const onsetLocal = (changeMs: number, fromMinutes: number): string =>
  new Date(changeMs + fromMinutes * 60_000).toISOString().slice(0, 19).replace(/[-:]/g, '');

/** PT1H50M: an event's length in whole minutes, so it is never zero or negative across a clock change. */
export function durationText(startIso: string, endIso: string): string {
  const minutes = Math.max(1, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `PT${h > 0 ? `${h}H` : ''}${m > 0 || h === 0 ? `${m}M` : ''}`;
}

/**
 * A VTIMEZONE for just this event: the offset in force at the start and, when the clocks change
 * during the event, the one after. Calendar apps that know the TZID use their own rules; the rest
 * still get the right times from this block.
 */
export function vtimezone(startIso: string, endIso: string, tz: string): string[] {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  const first = offsetMinutes(start, tz);
  const lines = ['BEGIN:VTIMEZONE', `TZID:${tz}`];
  lines.push(...observance(start, first, tz, '19700101T000000'));
  const change = transitionAfter(start, end, tz);
  if (change !== undefined) {
    lines.push(...observance(change, first, tz, onsetLocal(change, first)));
  }
  lines.push('END:VTIMEZONE');
  return lines;
}
