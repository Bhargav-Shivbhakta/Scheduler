import type { HoursSummary } from '../api/types';
import { fmt, S } from '../copy';
import { formatHours } from '../time';

export function totalMinutes(h: HoursSummary): number {
  return h.allocatedMinutes + h.proctoringMinutes;
}

/** No hours message at or under the limit; a plain sentence with the numbers over it. */
// @rule R-HRS-002
export function hoursNotice(h: HoursSummary): string | null {
  if (totalMinutes(h) <= h.limitMinutes) return null;
  return fmt(S.hours.over, {
    total: formatHours(totalMinutes(h)),
    limit: formatHours(h.limitMinutes),
  });
}
