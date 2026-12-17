import type { OverCapNumbers } from '../api/types';
import { fmt, S } from '../copy';
import { formatDate, formatHours } from '../time';

/** The warning with the worker's own numbers, in plain words (R-UX-006). */
// @rule R-UX-006
export function overCapWarning(n: OverCapNumbers): string {
  return fmt(S.overcap.numbers, {
    total: formatHours(n.allocatedMinutes + n.proctoringMinutes + n.thisShiftMinutes),
    allocated: formatHours(n.allocatedMinutes),
    proctoring: formatHours(n.proctoringMinutes + n.thisShiftMinutes),
    limit: formatHours(n.limitMinutes),
  });
}

export function confirmText(n: OverCapNumbers, tz: string): string {
  return fmt(S.overcap.confirmText, {
    max: formatHours(n.newGradingMaxMinutes),
    unit: n.unitLabel,
    week: formatDate(n.weekStart, tz),
    limit: formatHours(n.limitMinutes),
  });
}
