import type { BusyBlock } from './types';
import { isoWeekday, localDateKey, zonedToUtc } from './zone';

export interface Interval {
  readonly startsAt: number;
  readonly endsAt: number;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

function weeklyOn(
  block: Extract<BusyBlock, { kind: 'weekly' }>,
  dateKey: string,
  timeZone: string,
): Interval | null {
  if (isoWeekday(dateKey) !== block.weekday) return null;
  if (block.firstDate !== undefined && dateKey < block.firstDate) return null;
  if (block.lastDate !== undefined && dateKey > block.lastDate) return null;
  return {
    startsAt: zonedToUtc(dateKey, block.startMinute, timeZone),
    endsAt: zonedToUtc(dateKey, block.endMinute, timeZone),
  };
}

/** Local dates an event touches (its start date, and its last minute's date if different). */
function eventDates(event: Interval, timeZone: string): string[] {
  const first = localDateKey(event.startsAt, timeZone);
  const last = localDateKey(event.endsAt - 1, timeZone);
  return first === last ? [first] : [first, last];
}

/**
 * Whether the event overlaps any blocked time. Weekly patterns are expanded only for the
 * local date(s) the event itself falls on.
 */
// @rule R-CLM-003
export function overlapsBusy(
  event: Interval,
  blocks: readonly BusyBlock[],
  timeZone: string,
): boolean {
  const dates = eventDates(event, timeZone);
  return blocks.some((b) => {
    if (b.kind === 'once') return overlaps(event, b);
    return dates.some((d) => {
      const iv = weeklyOn(b, d, timeZone);
      return iv !== null && overlaps(event, iv);
    });
  });
}
