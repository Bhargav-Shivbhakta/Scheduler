import type { Meeting } from './types';

const DAY_TOKENS: readonly [string, number][] = [
  ['th', 4],
  ['tu', 2],
  ['sa', 6],
  ['su', 7],
  ['m', 1],
  ['t', 2],
  ['w', 3],
  ['r', 4],
  ['f', 5],
  ['s', 6],
  ['u', 7],
];

/** Weekdays (ISO 1 to 7) of a pattern such as "MWF" or "TuTh"; null when it is not one. */
export function parseDays(text: string): number[] | null {
  let rest = text.toLowerCase().replace(/[\s,/.-]/g, '');
  if (rest === '') return null;
  const days: number[] = [];
  while (rest !== '') {
    const hit = DAY_TOKENS.find(([token]) => rest.startsWith(token));
    if (hit === undefined) return null;
    if (!days.includes(hit[1])) days.push(hit[1]);
    rest = rest.slice(hit[0].length);
  }
  return days;
}

/** Minutes after midnight from "09:30 AM", "9:30am" or "13:30"; null when it is not a time. */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?$/i.exec(text.trim());
  if (m === null) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const suffix = m[3]?.toLowerCase();
  if (minute > 59) return null;
  if (suffix === undefined) return hour > 23 ? null : hour * 60 + minute;
  if (hour < 1 || hour > 12) return null;
  if (hour === 12) hour = 0;
  return (hour + (suffix === 'pm' ? 12 : 0)) * 60 + minute;
}

export const isArranged = (pattern: string): boolean => /^arr(?:anged)?$/i.test(pattern.trim());

export type MeetingParse =
  | { readonly ok: true; readonly meetings: Meeting[]; readonly noFixedTime: boolean }
  | { readonly ok: false; readonly column: 'pattern' | 'timeStart' | 'timeEnd' };

/**
 * Weekly meetings from the text cells. "ARR" (or nothing at all) means no fixed time, never an
 * error (R-IMP-005). Times are text; nothing is read as a number.
 */
// @rule R-IMP-005
export function parseMeetings(pattern: string, start: string, end: string): MeetingParse {
  if (isArranged(pattern) || (pattern.trim() === '' && start.trim() === '' && end.trim() === ''))
    return { ok: true, meetings: [], noFixedTime: true };
  const days = parseDays(pattern);
  if (days === null) return { ok: false, column: 'pattern' };
  const from = parseTime(start);
  if (from === null) return { ok: false, column: 'timeStart' };
  const to = parseTime(end);
  if (to === null || to <= from) return { ok: false, column: 'timeEnd' };
  const meetings = days.map((isoWeekday) => ({ isoWeekday, startMinute: from, endMinute: to }));
  return { ok: true, meetings, noFixedTime: false };
}

/** Text ID cells ("00123" stays; "123456789.0" from a numeric cell loses only the ".0"). */
export function cleanId(text: string): string {
  return text.trim().replace(/^(\d+)\.0+$/, '$1');
}
