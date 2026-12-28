import { localClock, type LocalClock } from './clock';
import { invalidInput } from './errors';

export interface ShiftNoteInput {
  /** The course, as the organization writes it (for example `CS 160`). */
  readonly course: string;
  readonly title: string;
  readonly startsAt: number;
  readonly endsAt: number;
}

const PART = /^[^\n\r]{1,80}$/;

/**
 * One line a worker can paste into the comment of their HR timesheet:
 * `{prefix} {course} {title}, {Ddd Mmm D} (scheduled {HH:MM}–{HH:MM} {TZ})`, in the organization's
 * zone (R13-1). It gives the SCHEDULED times only: no minutes, no total, and nothing that could
 * fill a time field. The prefix is the use case's own word (the pack passes it).
 */
// @rule R-RPT-008
export function shiftNote(prefix: string, shift: ShiftNoteInput, timeZone: string): string {
  const parts = [prefix, shift.course, shift.title];
  if (!parts.every((p) => typeof p === 'string' && PART.test(p)))
    throw invalidInput('The note text is not valid.');
  if (!(Number.isSafeInteger(shift.startsAt) && shift.endsAt > shift.startsAt))
    throw invalidInput('The shift times are not valid.');
  const a = localClock(shift.startsAt, timeZone);
  const b = localClock(shift.endsAt, timeZone);
  return `${prefix} ${shift.course} ${shift.title}, ${a.short} (scheduled ${rangeOf(a, b)})`;
}

/**
 * `10:00–11:50 PST`; over midnight `23:00–Fri Dec 18, 01:00 PST`; across a clock change each end
 * names its own zone, `01:30 PST–03:30 PDT`. The zone is always the organization's.
 */
function rangeOf(a: LocalClock, b: LocalClock): string {
  const end = a.date === b.date ? b.time : `${b.short}, ${b.time}`;
  if (a.zone === b.zone) return `${a.time}\u2013${end} ${b.zone}`;
  return `${a.time} ${a.zone}\u2013${end} ${b.zone}`;
}
