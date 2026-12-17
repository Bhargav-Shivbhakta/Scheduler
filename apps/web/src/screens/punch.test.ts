import { expect, it } from 'vitest';
import type { MySlot } from '../api/types';
import { S } from '../copy';
import { formatPunchWhen } from '../time';
import { eventOf, googleUrl, icsText, outlookUrl, subscribeLinks } from './calendar-links';
import { examName, isClaimed, punchNote } from './punch';

const TZ = 'America/Los_Angeles';
const slot: MySlot = {
  slotPath: 'orgs/o1/units/u1/events/e1/slots/s1',
  eventPath: 'orgs/o1/units/u1/events/e1',
  title: 'Midterm 2, CS 160',
  courseCode: 'CS 160',
  location: {
    building: 'Gateway Center',
    room: 'GMCS 333',
    mapUrl: 'https://maps.example.invalid/',
  },
  startsAt: '2026-12-17T18:00:00Z',
  endsAt: '2026-12-17T19:50:00Z',
  state: 'assigned',
  lateFrom: '2026-12-16T18:00:00Z',
};

it('[R-UX-048] P-48 (T-52): the punch note has the exact format, in the organization time zone', () => {
  expect(punchNote(slot, TZ)).toBe(
    'Proctoring: CS 160 Midterm 2, Thu Dec 17 (scheduled 10:00–11:50 PST)',
  );
  expect(punchNote(slot, 'America/New_York')).toBe(
    'Proctoring: CS 160 Midterm 2, Thu Dec 17 (scheduled 13:00–14:50 EST)',
  );
});

it('[R-UX-048] P-48: a note that runs past midnight names the second day', () => {
  expect(formatPunchWhen('2026-12-18T07:00:00Z', '2026-12-18T09:00:00Z', TZ)).toBe(
    'Thu Dec 17 (scheduled 23:00–Fri Dec 18, 01:00 PST)',
  );
});

it('[R-UX-048] [R-RPT-008] the clock-change forms name both zones, and the format matches Reporting', () => {
  expect(formatPunchWhen('2026-11-01T08:30:00Z', '2026-11-01T10:30:00Z', TZ)).toBe(
    'Sun Nov 1 (scheduled 01:30 PDT–02:30 PST)',
  );
  expect(formatPunchWhen('2026-03-08T09:30:00Z', '2026-03-08T11:30:00Z', TZ)).toBe(
    'Sun Mar 8 (scheduled 01:30 PST–04:30 PDT)',
  );
});

it('[R-UX-048] P-48: takes the exam name from the title, and only claimed slots get a note', () => {
  expect(examName(slot)).toBe('Midterm 2');
  expect(examName({ title: 'Odd title', courseCode: 'CS 160' })).toBe('Odd title');
  expect(isClaimed(slot)).toBe(true);
  expect(isClaimed({ ...slot, state: 'held' })).toBe(false);
  expect(S.punch.help).toBe(
    'This note describes the shift for your timesheet comment. Punch the times you actually worked, even if they differ from the schedule. Your HR timesheet is the official record.',
  );
  expect(punchNote(slot, TZ)).not.toMatch(/minute|hours? \d|\d+ ?min/i);
});

it('[R-UX-044] P-46: the event text is the class, the exam, the room and the times, and nothing else', () => {
  const event = eventOf(slot, TZ);
  expect(event).toEqual({
    title: 'Proctoring: CS 160 Midterm 2',
    location: 'GMCS 333',
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    timeZone: TZ,
  });
  const ics = icsText(event, '2026-12-16T20:00:00.000Z');
  expect(ics).toContain('SUMMARY:Proctoring: CS 160 Midterm 2');
  expect(ics).toContain('LOCATION:GMCS 333');
  expect(ics).toContain('DTSTART;TZID=America/Los_Angeles:20261217T100000');
  expect(ics).toContain('DURATION:PT1H50M');
  expect(ics).not.toContain('DTEND');
  expect(ics).toContain('BEGIN:VTIMEZONE\r\nTZID:America/Los_Angeles');
  expect(ics).toContain('DTSTAMP:20261216T200000Z');
  expect(ics).not.toMatch(/DESCRIPTION|ATTENDEE|ORGANIZER|orgs\/|Gateway/);
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
});

it('[R-UX-044] P-46: the Google and Outlook links carry the same few fields', () => {
  const event = eventOf(slot, TZ);
  const google = new URL(googleUrl(event));
  expect(google.origin).toBe('https://calendar.google.com');
  expect(google.searchParams.get('text')).toBe('Proctoring: CS 160 Midterm 2');
  expect(google.searchParams.get('dates')).toBe('20261217T180000Z/20261217T195000Z');
  expect(google.searchParams.get('location')).toBe('GMCS 333');
  expect(google.searchParams.get('ctz')).toBe(TZ);
  const outlook = new URL(outlookUrl(event));
  expect(outlook.origin).toBe('https://outlook.office.com');
  expect(outlook.searchParams.get('subject')).toBe('Proctoring: CS 160 Midterm 2');
  expect(new URL(outlookUrl(event, 'live')).origin).toBe('https://outlook.live.com');
  expect([...google.searchParams.keys()].sort()).toEqual([
    'action',
    'ctz',
    'dates',
    'location',
    'text',
  ]);
});

it('[R-UX-044] P-46: the one-time-copy line is the approved sentence', () => {
  expect(S.calendar.oneTime).toBe(
    'This is a one-time copy. Subscribe to your calendar feed to get changes automatically.',
  );
});

it('[R-UX-044] P-46: one-tap subscribe links for Google, Apple (webcal) and Outlook', () => {
  const feed = 'https://scheduler.example.invalid/ics/abc123';
  const links = subscribeLinks(feed);
  expect(links.apple).toBe('webcal://scheduler.example.invalid/ics/abc123');
  expect(decodeURIComponent(links.google.split('cid=')[1] ?? '')).toBe(links.apple);
  expect(decodeURIComponent(links.outlook.split('url=')[1]?.split('&')[0] ?? '')).toBe(feed);
  expect(links.outlook.startsWith('https://outlook.office.com/')).toBe(true);
  expect(links.outlookCom.startsWith('https://outlook.live.com/')).toBe(true);
  expect(subscribeLinks(links.apple).apple).toBe(links.apple);
});
