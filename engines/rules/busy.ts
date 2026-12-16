import { MS_PER_MINUTE, type BusyBlock } from './types';
import { addDays, isoWeekday, localDateKey, zonedToUtc } from './zone';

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
  if (isoWeekday(dateKey) !== block.isoWeekday) return null;
  if (block.firstDate !== undefined && dateKey < block.firstDate) return null;
  if (block.lastDate !== undefined && dateKey > block.lastDate) return null;
  return {
    startsAt: zonedToUtc(dateKey, block.startMinute, timeZone),
    endsAt: zonedToUtc(dateKey, block.endMinute, timeZone),
  };
}

/** Every local date an interval touches, from its first to its last millisecond. */
function eventDates(event: Interval, timeZone: string): string[] {
  const last = localDateKey(event.endsAt - 1, timeZone);
  const dates = [localDateKey(event.startsAt, timeZone)];
  while ((dates[dates.length - 1] as string) < last) {
    dates.push(addDays(dates[dates.length - 1] as string, 1));
  }
  return dates;
}

/**
 * Whether the slot, widened by the paid buffer on both sides ([start - buffer, end + buffer],
 * decision T-18), overlaps any blocked time. Weekly patterns are expanded only for the local
 * dates the widened interval covers.
 */
// @rule R-CLM-003, R-CLM-025
export function overlapsBusy(
  slot: Interval,
  blocks: readonly BusyBlock[],
  timeZone: string,
  bufferMinutes: number,
): boolean {
  const pad = bufferMinutes * MS_PER_MINUTE;
  const wide = { startsAt: slot.startsAt - pad, endsAt: slot.endsAt + pad };
  const dates = eventDates(wide, timeZone);
  return blocks.some((b) => {
    if (b.kind === 'once') return overlaps(wide, b);
    return dates.some((d) => {
      const iv = weeklyOn(b, d, timeZone);
      return iv !== null && overlaps(wide, iv);
    });
  });
}
