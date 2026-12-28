import { recordInvalid } from './errors';
import type { FeedItem } from './ports';

export const MAX_FEED_ITEMS = 500;
const STAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/;

function stamp(iso: string): string {
  const m = STAMP.exec(iso);
  if (!m || Number.isNaN(Date.parse(iso))) throw recordInvalid('A feed time is not valid.');
  return `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6]}Z`;
}

const escapeText = (s: string): string =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Folds a content line at 75 octets, continuing with a space (RFC 5545). */
function fold(line: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74;
    if (new TextEncoder().encode(current + ch).length > limit) {
      out.push(current);
      current = '';
    }
    current += ch;
  }
  out.push(current);
  return out.map((l, i) => (i === 0 ? l : ` ${l}`));
}

/**
 * A calendar feed of one person's own assignments: summary, room, start and end only. No hours,
 * no other person's name, no host (Legal N10-5). At most 500 items; more fails closed.
 */
export function buildIcs(items: readonly FeedItem[], now: Date): string {
  if (items.length > MAX_FEED_ITEMS) throw recordInvalid('The feed has too many items.');
  const at = stamp(now.toISOString());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Scheduler//Feed//EN',
    'CALSCALE:GREGORIAN',
  ];
  for (const i of items) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(i.uid)}@scheduler`,
      `DTSTAMP:${at}`,
      `DTSTART:${stamp(i.startsAt)}`,
      `DTEND:${stamp(i.endsAt)}`,
      `SUMMARY:${escapeText(i.summary)}`,
      `LOCATION:${escapeText(i.room)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.flatMap(fold).join('\r\n') + '\r\n';
}
