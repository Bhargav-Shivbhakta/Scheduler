import type { MySlot } from '../api/types';
import { fmt, S } from '../copy';
import { formatPunchWhen } from '../time';

/** The exam name without its course: a slot title is "<exam>, <course>". */
export const examName = (slot: Pick<MySlot, 'title' | 'courseCode'>): string =>
  slot.title.endsWith(`, ${slot.courseCode}`)
    ? slot.title.slice(0, -(slot.courseCode.length + 2))
    : slot.title;

/** "Proctoring: CS 160 Midterm 2, Thu Dec 18, 10:00–11:50", in the organization's time zone. */
export function punchNote(slot: MySlot, tz: string): string {
  return fmt(S.punch.format, {
    course: slot.courseCode,
    exam: examName(slot),
    when: formatPunchWhen(slot.startsAt, slot.endsAt, tz),
  });
}

/** Slots that count for a punch note: claimed, not held or only requested. */
export const isClaimed = (slot: MySlot): boolean =>
  slot.state === 'assigned' || slot.state === 'checked_in';
