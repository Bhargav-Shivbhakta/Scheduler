import { shownOutcomes } from './outcomes';
import { expect, it } from 'vitest';
import {
  CONFIRMATION_TEXT_VERSION,
  type BusyBlock,
  type HoursSummary,
  type MySlot,
  type OverCapNumbers,
} from '../api/types';
import { S } from '../copy';
import { parseBusy, describeBusy, stripId, type BusyForm } from './busy-model';
import { codeProblem, openForCheckIn } from './checkin-model';
import { hoursNotice, totalMinutes } from './hours-model';
import { confirmText, overCapWarning } from './overcap-text';

const hours = (allocated: number, proctoring: number): HoursSummary => ({
  weekStart: '2026-12-14T00:00:00Z',
  allocatedMinutes: allocated,
  proctoringMinutes: proctoring,
  limitMinutes: 1200,
});

it('[R-HRS-002] shows no message at 20 hours or less', () => {
  expect(hoursNotice(hours(840, 360))).toBeNull();
  expect(hoursNotice(hours(0, 0))).toBeNull();
  expect(totalMinutes(hours(840, 360))).toBe(1200);
});

it('[R-HRS-002] shows a sentence with the numbers one minute over', () => {
  expect(hoursNotice(hours(840, 361))).toBe(
    'Your allocated grading plus proctoring comes to 20 hours 1 minutes this week, above the 20 hours limit. Ask your coordinator to adjust it. Record every hour you actually work, so all of it is paid.',
  );
});

const numbers: OverCapNumbers = {
  ...hours(840, 360),
  thisShiftMinutes: 120,
  newGradingMaxMinutes: 720,
  unitLabel: 'your department',
  expiresAt: '2026-12-17T18:00:00Z',
};

it('[R-UX-006] states the total, both parts and the limit in one plain sentence', () => {
  const text = overCapWarning(numbers);
  expect(text).toContain('22 hours this week (14 hours grading allocated + 8 hours proctoring)');
  expect(text).toContain('The limit is 20 hours.');
  expect(text).not.toMatch(/\{|undefined/);
});

it('shows the fixed confirmation text with the maximum, the week and the limit', () => {
  const text = confirmText(numbers, 'America/Los_Angeles');
  expect(text).toBe(
    'I will grade no more than 12 hours for your department in the week of Dec 13, so my total stays within 20 hours. If I end up working more, I will tell my coordinator so all my hours are recorded and paid.',
  );
});

const slot = (patch: Partial<MySlot>): MySlot => ({
  slotPath: 'p',
  eventPath: 'e',
  title: 't',
  startsAt: '2026-12-16T18:00:00Z',
  endsAt: '2026-12-16T20:00:00Z',
  courseCode: 'CS 1',
  location: { building: 'b', room: 'r', mapUrl: 'https://maps.example.invalid/' },
  state: 'assigned',
  lateFrom: '2026-12-15T18:00:00Z',
  ...patch,
});

const start = Date.parse('2026-12-16T18:00:00Z');
it('opens 30 minutes before the start and closes at the end', () => {
  const list = [slot({})];
  expect(openForCheckIn(list, start - 30 * 60_000 - 1)).toHaveLength(0);
  expect(openForCheckIn(list, start - 30 * 60_000)).toHaveLength(1);
  expect(openForCheckIn(list, start + 2 * 3_600_000 - 1)).toHaveLength(1);
  expect(openForCheckIn(list, start + 2 * 3_600_000)).toHaveLength(0);
});

it('lists only assigned slots', () => {
  expect(
    openForCheckIn([slot({ state: 'checked_in' }), slot({ state: 'requested' })], start),
  ).toEqual([]);
});

it('explains a short code in a sentence with the count', () => {
  expect(codeProblem('')).toBe(S.checkin.none);
  expect(codeProblem('12345')).toBe('That code has 5 digits. Enter all 6.');
  expect(codeProblem('123456')).toBeUndefined();
});

const form = (patch: Partial<BusyForm>): BusyForm => ({
  kind: 'once',
  date: '2026-12-17',
  weekday: '2',
  start: '09:00',
  end: '10:30',
  ...patch,
});
const tz = 'America/Los_Angeles';

it('turns a one-time block into UTC times and nothing else', () => {
  expect(parseBusy(form({}), tz)).toEqual({
    input: {
      kind: 'once',
      startsAt: '2026-12-17T17:00:00.000Z',
      endsAt: '2026-12-17T18:30:00.000Z',
    },
  });
});

it('turns a weekly block into a weekday and minutes', () => {
  expect(parseBusy(form({ kind: 'weekly' }), tz)).toEqual({
    input: { kind: 'weekly', weekday: 2, startMinute: 540, endMinute: 630 },
  });
});

it('explains each problem in a sentence', () => {
  expect(parseBusy(form({ start: '' }), tz)).toEqual({ problem: S.busy.needTimes });
  expect(parseBusy(form({ end: '09:00' }), tz)).toEqual({ problem: S.busy.endBeforeStart });
  expect(parseBusy(form({ date: '' }), tz)).toEqual({ problem: S.busy.needDate });
});

it('describes blocks and strips ids for undo', () => {
  const once: BusyBlock = {
    id: 'b1',
    kind: 'once',
    startsAt: '2026-12-17T17:00:00Z',
    endsAt: '2026-12-17T18:30:00Z',
  };
  const weekly: BusyBlock = {
    id: 'b2',
    kind: 'weekly',
    weekday: 2,
    startMinute: 540,
    endMinute: 630,
  };
  expect(describeBusy(once, tz)).toBe('Thu, Dec 17, 9:00 to 10:30 AM PST');
  expect(describeBusy(weekly, tz)).toBe('Every Tuesday, 9:00 AM to 10:30 AM');
  expect(stripId(once)).toEqual({ kind: 'once', startsAt: once.startsAt, endsAt: once.endsAt });
  expect(stripId(weekly)).toEqual({
    kind: 'weekly',
    weekday: 2,
    startMinute: 540,
    endMinute: 630,
  });
});

it('C-13: the over-20 confirmation text is pinned to wording version worker-v1', () => {
  expect(CONFIRMATION_TEXT_VERSION).toBe('worker-v1');
  expect(S.overcap.confirmText).toBe(
    'I will grade no more than {max} for {unit} in the week of {week}, so my total stays within {limit}. If I end up working more, I will tell my coordinator so all my hours are recorded and paid.',
  );
});

it('R2-5: an approval without its maximum is not shown, other outcomes are', () => {
  const items = [
    { id: 'a', kind: 'approved', title: 'Midterm, CS 150', maxMinutes: 600 },
    { id: 'b', kind: 'approved', title: 'Final, CS 150' },
    { id: 'c', kind: 'declined', title: 'Quiz, CS 107' },
  ] as const;
  expect(shownOutcomes(items).map((o) => o.id)).toEqual(['a', 'c']);
});
