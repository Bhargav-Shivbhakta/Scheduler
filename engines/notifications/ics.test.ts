import { expect, it } from 'vitest';
import { buildIcs, MAX_FEED_ITEMS } from './ics';
import { feedItem } from './testing.ports.fakes';

const NOW = new Date('2027-03-01T08:30:15.123Z');

it('builds a calendar with CRLF lines', () => {
  const out = buildIcs([feedItem(0)], NOW);
  expect(out.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
  expect(out.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
  expect(out).toContain('DTSTAMP:20270301T083015Z');
  expect(out).toContain('UID:s0@scheduler');
  expect(out).toContain('LOCATION:GMCS 333');
});

it('is an empty calendar when there are no assignments', () => {
  expect(buildIcs([], NOW)).not.toContain('BEGIN:VEVENT');
});

it('escapes commas, semicolons, backslashes and new lines', () => {
  const item = { ...feedItem(0), summary: 'A, B; C\\D\nE' };
  expect(buildIcs([item], NOW)).toContain('SUMMARY:A\\, B\\; C\\\\D\\nE');
});

it('folds long lines at 75 octets', () => {
  const item = { ...feedItem(0), summary: 'x'.repeat(200) + 'é'.repeat(40) };
  const lines = buildIcs([item], NOW).split('\r\n');
  for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  expect(lines.some((l) => l.startsWith(' '))).toBe(true);
});

it('refuses a bad time and too many items', () => {
  expect(() => buildIcs([{ ...feedItem(0), startsAt: 'soon' }], NOW)).toThrow('feed time');
  expect(() => buildIcs([{ ...feedItem(0), endsAt: '2027-13-40T00:00:00Z' }], NOW)).toThrow(
    'feed time',
  );
  const many = Array.from({ length: MAX_FEED_ITEMS + 1 }, (_, i) => feedItem(i));
  expect(() => buildIcs(many, NOW)).toThrow('too many');
});
