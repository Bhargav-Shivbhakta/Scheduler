import { addDays, isoWeekday, localDateKey, validateBusyBlock, zonedToUtc } from '../rules';
import { invalidInput, viaRules } from './errors';
import type { OfferingDoc } from './types';
import { iso } from './validate';

const LOOKAHEAD_DAYS = 14;

export interface Prefill {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly locationIds: readonly string[];
}

/**
 * The next class meeting after `nowMs`, as an event time and room: date, time, length and room
 * come from the offering and the host may change every one of them. An offering with no fixed
 * meeting time (or none in the next two weeks) cannot be pre-filled and throws INVALID_INPUT.
 */
// @rule R-EXM-008
export function prefillFromOffering(
  offering: Pick<OfferingDoc, 'pattern' | 'locationId'>,
  nowMs: number,
  timeZone: string,
): Prefill {
  const today = viaRules(() => localDateKey(nowMs, timeZone));
  const found: { start: number; end: number }[] = [];
  for (let d = 0; d <= LOOKAHEAD_DAYS; d++) {
    const date = addDays(today, d);
    for (const m of offering.pattern) {
      viaRules(() => validateBusyBlock({ kind: 'weekly', ...m }));
      if (m.isoWeekday !== isoWeekday(date)) continue;
      const start = zonedToUtc(date, m.startMinute, timeZone);
      if (start > nowMs) {
        found.push({ start, end: start + (m.endMinute - m.startMinute) * 60_000 });
      }
    }
  }
  const next = found.sort((a, b) => a.start - b.start)[0];
  if (next === undefined) throw invalidInput('This course has no meeting time to start from.');
  const rooms = offering.locationId === null ? [] : [offering.locationId];
  return { startsAt: iso(next.start), endsAt: iso(next.end), locationIds: rooms };
}
