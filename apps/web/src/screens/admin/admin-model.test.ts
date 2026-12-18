import { expect, it } from 'vitest';
import type { PersonSummary, SummaryRow } from '../../api/types';
import { calendarDate, dueIn, dueText, hoursNumber } from './admin-model';
import { groupIssues, typedMatches, canCommit, ISSUES_SHOWN } from './import-model';
import { endEarlyText, endsSoonText } from './temp-model';
import { blockerOf, blockerText } from './admin-model';
import { lateNote, pageCount, pageOf, PAGE_SIZE, totalLines } from './summary-model';
import { daysLeft } from './temp-model';

const NOW = Date.parse('2026-12-16T18:00:00Z');
const at = (ms: number) => new Date(NOW + ms).toISOString();

it('[R-UX-086] due time reads from the server-corrected clock in hours or minutes', () => {
  expect(dueIn(at(3 * 3_600_000), NOW)).toBe('Due in 3 h');
  expect(dueIn(at(3 * 3_600_000 + 59 * 60_000), NOW)).toBe('Due in 3 h');
  expect(dueIn(at(60 * 60_000), NOW)).toBe('Due in 1 h');
  expect(dueIn(at(59 * 60_000), NOW)).toBe('Due in 59 min');
  expect(dueIn(at(1000), NOW)).toBe('Due in 1 min');
  expect(dueIn(at(-5000), NOW)).toBe('Due in 1 min');
});

it('[R-UX-086] a device clock 5 minutes off changes the answer only through the corrected clock', () => {
  const device = NOW + 5 * 60_000;
  expect(dueIn(at(20 * 60_000), device)).toBe('Due in 15 min');
  expect(dueIn(at(20 * 60_000), NOW)).toBe('Due in 20 min');
});

it('[R-UX-086] an item past its due time says so and is never removed; one without a time has no line', () => {
  expect(dueText(at(-2 * 3_600_000), NOW, 'America/Los_Angeles')).toBe(
    'Past due since Wed, Dec 16, 8:00 AM PST. Nothing changes until you decide.',
  );
  expect(dueText(at(2 * 3_600_000), NOW, 'America/Los_Angeles')).toBe(
    'Due Wed, Dec 16, 12:00 PM PST',
  );
  expect(dueText(null, NOW, 'America/Los_Angeles')).toBeNull();
  expect(dueText(at(0), NOW, 'America/Los_Angeles')).toMatch(/^Past due since/);
});

it('[R-UX-090] hours in a sentence are plain numbers and dates have no zone shift', () => {
  expect(hoursNumber(13 * 60)).toBe('13');
  expect(hoursNumber(13 * 60 + 30)).toBe('13.5');
  expect(hoursNumber(0)).toBe('0');
  expect(calendarDate('2026-12-14')).toBe('Dec 14, 2026');
});

const row = (over: Partial<SummaryRow> = {}): SummaryRow => ({
  course: 'CS 150',
  title: 'Midterm',
  date: '2026-12-14',
  scheduledStart: '09:00',
  scheduledEnd: '11:00',
  checkedInAt: '2026-12-14 09:07',
  method: 'Check-in code',
  confirmedBy: null,
  status: 'present',
  statusLabel: 'Checked in',
  minutes: 120,
  canChangeNote: null,
  updatedNote: null,
  lateAt: '9:07 AM',
  ...over,
});

it('[R-UX-098] the late note shows exactly when the server sent lateAt, and for no other reason', () => {
  expect(lateNote(row())).toBe('Checked in at 9:07 AM, after the exam started');
  expect(lateNote(row({ method: 'Confirmed by professor' }))).toBe(
    'Checked in at 9:07 AM, after the exam started',
  );
  const { lateAt: _gone, ...none } = row();
  void _gone;
  expect(lateNote(none)).toBeNull();
});

const person = (n: number): PersonSummary => ({
  personId: `p${n}`,
  displayName: `Person ${String(n).padStart(3, '0')}`,
  rows: [row()],
  part: { shifts: 1, scheduledMinutes: 120, checkedInMinutes: 120 },
  month: {
    shifts: 1,
    scheduledMinutes: 240,
    checkedInMinutes: 120,
    monthKey: '2026-12',
    monthClosed: false,
  },
  totalsLabel: 'in {unit} only',
  totalHeadings: {
    part: 'Scheduled minutes, this part',
    partCheckedIn: 'Scheduled minutes of shifts with a check-in, this part',
    month: 'Scheduled minutes, {month} so far',
    monthCheckedIn: 'Scheduled minutes of shifts with a check-in, {month} so far',
  },
});

it('[R-UX-087] people are sorted A to Z and shown 50 a page', () => {
  const all = Array.from({ length: 120 }, (_, i) => person(120 - i));
  expect(PAGE_SIZE).toBe(50);
  expect(pageCount(all)).toBe(3);
  expect(pageOf(all, 0)[0]?.displayName).toBe('Person 001');
  expect(pageOf(all, 0)).toHaveLength(50);
  expect(pageOf(all, 2)).toHaveLength(20);
  expect(pageOf(all, 3)).toHaveLength(0);
  expect(pageCount([])).toBe(1);
});

it('[R-UX-087] every total says which department it is in only', () => {
  const lines = totalLines(person(1), 'Computer Science', 'December 2026');
  expect(lines).toHaveLength(4);
  for (const l of lines) expect(l).toMatch(/in Computer Science only$/);
  expect(lines[2]).toBe(
    'Scheduled minutes, December 2026 so far: 240 min in Computer Science only',
  );
});

it('[R-UX-089] issues are grouped by code with the whole count, and at most 200 of each are listed', () => {
  const issue = (code: string, n: number) => ({
    id: `${code}:${n}`,
    code,
    severity: 'review' as const,
    row: n,
    column: 'B',
    status: 'open' as const,
    fixes: ['accept'],
  });
  const issues = [...Array.from({ length: 250 }, (_, n) => issue('A', n)), issue('B', 1)];
  const [a, b] = groupIssues(issues);
  expect([a?.code, a?.total, a?.shown.length]).toEqual(['A', 250, ISSUES_SHOWN]);
  expect([b?.code, b?.total, b?.shown.length]).toEqual(['B', 1, 1]);
});

it('[R-UX-089] a typed count must be exactly the number', () => {
  expect(typedMatches('25', 25)).toBe(true);
  for (const bad of ['', '24', ' 25', '25 ', '25 people', '025x', '+25', '2.5e1', '-25'])
    expect(typedMatches(bad, 25), bad).toBe(false);
  expect(typedMatches('0', 0)).toBe(true);
});

it('[R-UX-089] the commit button needs every confirmation before it works', () => {
  const all = {
    open: 0,
    roster: true,
    attested: true,
    removals: 25,
    typedRemovals: '25',
    needsSecond: true,
    second: true,
    additions: 30,
    typedAdditions: '30',
  };
  expect(canCommit(all)).toBe(true);
  expect(canCommit({ ...all, open: 1 })).toBe(false);
  expect(canCommit({ ...all, attested: false })).toBe(false);
  expect(canCommit({ ...all, typedRemovals: '24' })).toBe(false);
  expect(canCommit({ ...all, second: false })).toBe(false);
  expect(canCommit({ ...all, typedAdditions: '' })).toBe(false);
  expect(canCommit({ ...all, roster: false, attested: false, typedRemovals: '' })).toBe(true);
  expect(canCommit({ ...all, removals: 0, needsSecond: false, additions: 5 })).toBe(true);
});

it('[R-UX-088] days left count calendar days in the organization zone, also over a DST change', () => {
  const la = 'America/Los_Angeles';
  const now = Date.parse('2027-03-08T18:00:00Z');
  expect(daysLeft('2027-03-15T06:59:59.999Z', now, la)).toBe(6);
  expect(daysLeft('2027-03-10T07:59:59.999Z', now, la)).toBe(1);
  expect(daysLeft('2027-03-10T07:59:59.999Z', Date.parse('2027-03-09T20:00:00Z'), la)).toBe(0);
  expect(daysLeft('2027-03-08T07:59:59.999Z', now, la)).toBe(-1);
  expect(daysLeft('2027-11-09T07:59:59.999Z', Date.parse('2027-11-02T18:00:00Z'), la)).toBe(6);
});

it('[R-UX-088] the end-early confirmation has its own words for 0 shifts, 1 shift and 2 or more', () => {
  expect(endEarlyText('Pat', 'May 1', 0)).toBe(
    "End Pat's access on May 1? Pat has no shifts after that date. Pat is told the new date, not the reason.",
  );
  expect(endEarlyText('Pat', 'May 1', 1)).toContain('1 shift after that date will be released');
  expect(endEarlyText('Pat', 'May 1', 2)).toContain('2 shifts after that date will be released');
  expect(endsSoonText(1)).toBe('Ends in 1 day');
  expect(endsSoonText(3)).toBe('Ends in 3 days');
});

const base = {
  expiresAt: '2027-01-12T00:00:00.000Z',
  state: 'pending',
  now: Date.parse('2027-01-11T00:00:00Z'),
  loading: false,
  online: true,
  busy: false,
};

it('[R-UX-086] a request that expires while its sheet is open turns the buttons off and says it expired', () => {
  expect(blockerOf(base)).toBeNull();
  const late = { ...base, now: Date.parse('2027-01-12T00:00:00Z') };
  expect(blockerOf(late)).toBe('expired');
  expect(blockerText('expired')).toBe('This request expired.');
});

it('[R-UX-084] while loading, or offline, the actions are off and a sentence says why; a plain save needs no sentence', () => {
  expect(blockerOf({ ...base, loading: true })).toBe('loading');
  expect(blockerText('loading')).toBe('Loading the latest. You can decide when it has loaded.');
  expect(blockerOf({ ...base, online: false })).toBe('offline');
  expect(blockerText('offline')).toBe('Decisions and uploads need a connection.');
  expect(blockerOf({ ...base, busy: true })).toBe('busy');
  expect(blockerText('busy')).toBeNull();
});
