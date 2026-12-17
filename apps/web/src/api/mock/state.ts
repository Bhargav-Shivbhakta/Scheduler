import type { BusyBlock, HoursSummary, MySlot, OpenExam, PrefType } from '../types';

export const MOCK_CODE = '482913';
export const MOCK_TZ = 'America/Los_Angeles';
const HOUR = 3_600_000;
const iso = (ms: number): string => new Date(ms).toISOString();

export type Behavior = 'normal' | 'overcap' | 'lost' | 'ineligible';
export type Mutable<T> = { -readonly [K in keyof T]: T[K] };
export interface ExamRecord {
  exam: Mutable<OpenExam>;
  behavior: Behavior;
}

export interface MockState {
  exams: ExamRecord[];
  mine: MySlot[];
  busy: BusyBlock[];
  muted: PrefType[];
  calendarActive: boolean;
  surveysEnabled: boolean;
  pendingSurveys: number;
  hours: HoursSummary;
  checkInAttempts: number[];
  nextId: number;
}

function exam(
  id: string,
  title: string,
  room: string,
  startsInH: number,
  spots: number,
  now: number,
) {
  const start = now + startsInH * HOUR;
  const eligibility = { ok: true } as const;
  return {
    eventPath: `orgs/o1/units/u1/events/${id}`,
    holdSlotPath: spots > 0 ? `orgs/o1/units/u1/events/${id}/slots/s1` : null,
    title,
    startsAt: iso(start),
    endsAt: iso(start + 2 * HOUR),
    room,
    spotsLeft: spots,
    eligibility,
  } satisfies OpenExam;
}

function held(id: string, title: string, startsInMin: number, now: number): MySlot {
  const start = now + startsInMin * 60_000;
  return {
    slotPath: `orgs/o1/units/u1/events/${id}/slots/mine`,
    eventPath: `orgs/o1/units/u1/events/${id}`,
    title,
    startsAt: iso(start),
    endsAt: iso(start + 2 * HOUR),
    room: 'GMCS 333',
    state: 'assigned',
    lateFrom: iso(start - 24 * HOUR),
  };
}

/** Monday 00:00 UTC of the week containing `ms`. */
function mondayOf(ms: number): string {
  const d = new Date(ms);
  const back = (d.getUTCDay() + 6) % 7;
  return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
}

export interface MockOptions {
  surveys?: boolean;
}

/** Generated test data only: no real people, courses or rooms. */
export function initialState(now: number, options: MockOptions = {}): MockState {
  const ineligible = exam('e5', 'Quiz 3, STAT 119', 'SHW 105', 60, 2, now);
  const exams: ExamRecord[] = [
    { exam: exam('e1', 'Midterm 2, CS 160', 'GMCS 333', 52, 2, now), behavior: 'normal' },
    { exam: exam('e2', 'Midterm 1, CS 150', 'GMCS 214', 76, 1, now), behavior: 'overcap' },
    { exam: exam('e3', 'Final, MATH 150', 'AL 101', 100, 1, now), behavior: 'lost' },
    { exam: exam('e4', 'Midterm, CS 210', 'GMCS 405', 124, 1, now), behavior: 'normal' },
    {
      exam: { ...ineligible, eligibility: { ok: false, reason: 'TIME_CONFLICT' } },
      behavior: 'ineligible',
    },
  ];
  return {
    exams,
    mine: [
      held('m1', 'Midterm, CS 108', 4320, now),
      held('m2', 'Quiz, CS 107', 600, now),
      held('m3', 'Final, CS 096', 20, now),
    ],
    busy: [],
    muted: [],
    calendarActive: false,
    surveysEnabled: options.surveys === true,
    pendingSurveys: options.surveys === true ? 1 : 0,
    hours: {
      weekStart: mondayOf(now),
      allocatedMinutes: 14 * 60,
      proctoringMinutes: 6 * 60,
      limitMinutes: 20 * 60,
    },
    checkInAttempts: [],
    nextId: 1,
  };
}
