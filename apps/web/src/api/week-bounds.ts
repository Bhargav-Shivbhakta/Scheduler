import { zonedToUtc } from '../time';
import { addDays } from './week';

/**
 * The instants a summary week covers in the organization's zone: local midnight on its Monday to
 * local midnight on the next Monday (exclusive). A week with a clock change is 167 or 169 hours
 * long, never a fixed 168 (the server's bounds, R-RPT-002).
 */
export function weekBounds(monday: string, tz: string): { startsAt: string; endsAt: string } {
  return {
    startsAt: zonedToUtc(monday, '00:00', tz),
    endsAt: zonedToUtc(addDays(monday, 7), '00:00', tz),
  };
}

export const hoursBetween = (from: string, to: string): number =>
  (Date.parse(to) - Date.parse(from)) / 3_600_000;
