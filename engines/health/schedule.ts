import { localTime } from './clock';

export type StartDecision =
  | { readonly action: 'wait' }
  | { readonly action: 'exists'; readonly date: string }
  | { readonly action: 'start'; readonly date: string }
  | { readonly action: 'missed'; readonly date: string };

export const START_HOUR = 2;
export const CATCH_UP_UNTIL_HOUR = 6;

/**
 * One run per organization per local date. It starts at the first instant at or after 02:00 org
 * time (on the spring-forward day 02:00 does not exist, so that is 03:00), may catch up until
 * 06:00, and after that the date is marked missed and ops is alerted. A fall-back day has one
 * 02:00, and the date marker stops a second run.
 */
// @rule R-HLT-001
export function decideStart(
  nowMs: number,
  timeZone: unknown,
  markerExists: boolean,
): StartDecision {
  const local = localTime(nowMs, timeZone);
  if (markerExists) return { action: 'exists', date: local.date };
  if (local.hour < START_HOUR) return { action: 'wait' };
  if (local.hour < CATCH_UP_UNTIL_HOUR) return { action: 'start', date: local.date };
  return { action: 'missed', date: local.date };
}

/** The date `days` before `date`, as `YYYY-MM-DD` (calendar arithmetic, no zone involved). */
export function minusDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
