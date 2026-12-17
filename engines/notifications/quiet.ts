import { invalidInput } from './errors';
import type { Template } from './templates';
import type { QuietHours } from './types';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY_MINUTES = 1440;
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** `"22:00"` to minutes after midnight. */
export function parseClock(value: unknown, what: string): number {
  const m = typeof value === 'string' ? HHMM.exec(value) : null;
  if (!m) throw invalidInput(`The ${what} must look like 22:00.`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Start and end differ; the window may wrap midnight. */
export function cleanQuiet(value: unknown): QuietHours {
  const q = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const startMinute = parseClock(q['start'], 'quiet-hours start');
  const endMinute = parseClock(q['end'], 'quiet-hours end');
  if (startMinute === endMinute) throw invalidInput('Quiet hours need a start and a later end.');
  return { startMinute, endMinute };
}

/** Minutes after local midnight in the time zone. An unknown zone is refused. */
export function localMinute(at: Date, timeZone: string): number {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(at);
  } catch {
    throw invalidInput('The organization time zone is not valid.');
  }
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return get('hour') * 60 + get('minute');
}

/** Start inclusive, end exclusive. */
export function inWindow(minute: number, q: QuietHours): boolean {
  return q.startMinute < q.endMinute
    ? minute >= q.startMinute && minute < q.endMinute
    : minute >= q.startMinute || minute < q.endMinute;
}

/** The first instant at or after `now` when local time reaches the end of the window. */
export function windowEnd(now: Date, timeZone: string, q: QuietHours): Date {
  const wait = (q.endMinute - localMinute(now, timeZone) + DAY_MINUTES) % DAY_MINUTES;
  return new Date(now.getTime() - (now.getTime() % MINUTE) + wait * MINUTE);
}

export interface HoldInput {
  readonly template: Template;
  readonly personal: QuietHours | null;
  readonly org: QuietHours;
  readonly timeZone: string;
  readonly now: Date;
  readonly startsAt: Date | null;
}

const within = (startsAt: Date | null, now: Date, ms: number): boolean =>
  startsAt !== null && startsAt.getTime() - now.getTime() <= ms;

/**
 * When a push must wait until, or null to send now. Email follows `delivery.ts` (R-NOT-022).
 * - Competitive alerts: the organization's window, the same for everyone, personal hours
 *   ignored; released together at its end unless the shift starts within 24 hours.
 * - Required notices: personal hours, only while the shift is more than 12 hours away.
 * - Everything else: personal hours.
 */
export function pushHoldUntil(i: HoldInput): Date | null {
  const { template: t } = i;
  const quiet = t.competitive ? i.org : i.personal;
  if (quiet === null || !inWindow(localMinute(i.now, i.timeZone), quiet)) return null;
  if (t.competitive && within(i.startsAt, i.now, 24 * HOUR)) return null;
  if (t.required && (i.startsAt === null || within(i.startsAt, i.now, 12 * HOUR))) return null;
  return windowEnd(i.now, i.timeZone, quiet);
}
