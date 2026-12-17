import type { MySlot } from '../api/types';
import { fmt, S } from '../copy';
import { examName } from './punch';
import { durationText, localBasic, vtimezone } from './ics-zone';

/** Event text is the class, the exam, the room and the times only (P-46): no names, no hours. */
export interface CalendarEvent {
  readonly title: string;
  readonly location: string;
  readonly startsAt: string;
  readonly endsAt: string;
  /** The organization's IANA zone: calendar files and links carry it (P-56). */
  readonly timeZone: string;
}

// @rule R-UX-044
export function eventOf(slot: MySlot, timeZone: string): CalendarEvent {
  return {
    title: fmt(S.calendar.eventTitle, { course: slot.courseCode, exam: examName(slot) }),
    location: slot.location.room,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
    timeZone,
  };
}

/** 20261218T180000Z */
const basic = (iso: string): string => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function googleUrl(e: CalendarEvent): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${basic(e.startsAt)}/${basic(e.endsAt)}`,
    location: e.location,
    ctz: e.timeZone,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** Microsoft 365 (outlook.office.com, SDSU's mail) or personal Outlook.com (outlook.live.com). */
export type OutlookHost = 'office' | 'live';
const OUTLOOK_HOST: Readonly<Record<OutlookHost, string>> = {
  office: 'https://outlook.office.com',
  live: 'https://outlook.live.com',
};

export function outlookUrl(e: CalendarEvent, host: OutlookHost = 'office'): string {
  const q = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: e.title,
    startdt: e.startsAt,
    enddt: e.endsAt,
    location: e.location,
  });
  return `${OUTLOOK_HOST[host]}/calendar/0/deeplink/compose?${q.toString()}`;
}

const escapeText = (t: string): string =>
  t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Folds a content line at 75 characters, as RFC 5545 asks. */
function fold(line: string): string {
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 74) parts.push(line.slice(i, i + 74));
  return parts.join('\r\n ');
}

function uidOf(e: CalendarEvent): string {
  let h = 2166136261;
  for (const ch of `${e.title}|${e.startsAt}|${e.location}`) {
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  }
  return `${h.toString(16)}@scheduler.invalid`;
}

/** An iCalendar file with one event, in the organization's zone (TZID); the length is a DURATION so a clock change never makes it zero. It has no description, attendee or organizer. */
export function icsText(e: CalendarEvent, nowIso: string): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Scheduler//Exam proctoring//EN',
    'CALSCALE:GREGORIAN',
    ...vtimezone(e.startsAt, e.endsAt, e.timeZone),
    'BEGIN:VEVENT',
    `UID:${uidOf(e)}`,
    `DTSTAMP:${basic(nowIso)}`,
    `DTSTART;TZID=${e.timeZone}:${localBasic(e.startsAt, e.timeZone)}`,
    `DURATION:${durationText(e.startsAt, e.endsAt)}`,
    `SUMMARY:${escapeText(e.title)}`,
    `LOCATION:${escapeText(e.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

const outlookSubscribe = (host: OutlookHost, https: string): string =>
  `${OUTLOOK_HOST[host]}/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=Scheduler`;

/** The feed's one-tap subscribe links (P-46). The feed address is the person's secret. */
export function subscribeLinks(feedUrl: string) {
  const https = feedUrl.replace(/^webcal:/, 'https:');
  const webcal = https.replace(/^https?:/, 'webcal:');
  return {
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    apple: webcal,
    outlook: outlookSubscribe('office', https),
    outlookCom: outlookSubscribe('live', https),
  };
}
