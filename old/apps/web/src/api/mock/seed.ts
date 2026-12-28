import { seedTesters } from './trial';
import type { MySlot, OpenExam, OverCapNumbers } from '../types';
import {
  courseOf,
  HOUR,
  iso,
  place,
  unitOf,
  type ExamRecord,
  type MockOptions,
  type MockState,
} from './state';

function exam(
  unitId: string,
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
    eventPath: `orgs/o1/units/${unitId}/events/${id}`,
    holdSlotPath: spots > 0 ? `orgs/o1/units/${unitId}/events/${id}/slots/s1` : null,
    unit: unitOf(unitId),
    title,
    startsAt: iso(start),
    endsAt: iso(start + 2 * HOUR),
    courseCode: courseOf(title),
    location: place(room),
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
    courseCode: courseOf(title),
    location: place('GMCS 333'),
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

/** Generated test data only: no real people, courses or rooms. */
function seedExams(now: number): ExamRecord[] {
  const ineligible = exam('u3', 'e5', 'Quiz 3, STAT 119', 'SHW 105', 60, 2, now);
  return [
    { exam: exam('u1', 'e1', 'Midterm 2, CS 160', 'GMCS 333', 52, 2, now), behavior: 'normal' },
    { exam: exam('u1', 'e2', 'Midterm 1, CS 150', 'GMCS 214', 76, 1, now), behavior: 'overcap' },
    { exam: exam('u2', 'e3', 'Final, MATH 150', 'AL 101', 100, 1, now), behavior: 'lost' },
    { exam: exam('u1', 'e4', 'Midterm, CS 210', 'GMCS 405', 124, 1, now), behavior: 'normal' },
    { exam: exam('u2', 'e6', 'Final, MATH 252', 'AL 101', 148, 2, now), behavior: 'normal' },
    {
      exam: { ...ineligible, eligibility: { ok: false, reason: 'TIME_CONFLICT' } },
      behavior: 'ineligible',
    },
  ];
}

const seedUnitHours = () => [
  { unit: unitOf('u1'), allocatedMinutes: 10 * 60, proctoringMinutes: 3 * 60 },
  { unit: unitOf('u2'), allocatedMinutes: 4 * 60, proctoringMinutes: 3 * 60 },
  { unit: unitOf('u3'), allocatedMinutes: 0, proctoringMinutes: 0 },
];

/** Generated test data only: no real people, courses or rooms. */
export function initialState(now: number, options: MockOptions = {}): MockState {
  const exams = seedExams(now);
  const scenarios = options.scenarios ?? [];
  const state: MockState = {
    exams,
    mine: [
      held('m1', 'Midterm, CS 108', 4320, now),
      held('m2', 'Quiz, CS 107', 600, now),
      held('m3', 'Final, CS 096', 20, now),
    ],
    outcomes: [],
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
    unitHours: seedUnitHours(),
    confirmedOfferings: new Set<string>(),
    confirmedCourses: new Set(
      scenarios.includes('enrolment') ? [] : exams.map((r) => r.exam.courseCode),
    ),
    devices: new Set(),
    deviceRegistrations: 0,
    checkInAttempts: [],
    nextId: 1,
    trial: {
      ackRequired: scenarios.includes('trialnotice'),
      phoneRequired: scenarios.includes('trialphone'),
      testers: seedTesters(now),
    },
  };
  return withScenarios(state, scenarios, now);
}

/** Adds the states that need an earlier event: ended requests, a missed check-in, an admin move. */
function withScenarios(state: MockState, scenarios: readonly string[], now: number): MockState {
  const base = state.mine[0] as MySlot;
  if (scenarios.includes('outcomes')) {
    state.outcomes = [
      { id: 'o1', kind: 'approved', title: 'Midterm, CS 108', maxMinutes: 12 * 60 },
      { id: 'o2', kind: 'declined', title: 'Quiz 2, CS 107' },
      { id: 'o3', kind: 'expired', title: 'Final, CS 096' },
    ];
  }
  if (scenarios.includes('changed')) {
    state.mine[0] = {
      ...base,
      location: place('GMCS 405'),
      change: { what: 'both', noticeUrl: `#/notices/u1/${base.eventPath.split('/').pop()}` },
    };
  }
  // Check-in opens 30 minutes before the start, so at 33 minutes it is 3 minutes away (P-56).
  if (scenarios.includes('soon')) state.mine[2] = held('m3', 'Final, CS 096', 33, now);
  if (scenarios.includes('nocheckin')) state.mine.unshift(noCheckinSlot(base, now));
  if (scenarios.includes('moved'))
    state.mine.unshift(movedSlot(base, movedNumbers(state, now), now));
  return state;
}

function noCheckinSlot(base: MySlot, now: number): MySlot {
  const past = now - 3 * HOUR;
  return {
    ...base,
    slotPath: 'orgs/o1/units/u1/events/n1/slots/mine',
    eventPath: 'orgs/o1/units/u1/events/n1',
    title: 'Final, CS 096',
    startsAt: iso(past),
    endsAt: iso(past + 2 * HOUR),
    state: 'no_checkin',
    noCheckin: {
      confirmBy: iso(now + 20 * HOUR),
      contestBy: iso(now + 44 * HOUR),
      checkinPath: 'orgs/o1/units/u1/events/n1/records/mine',
    },
  };
}

function movedSlot(base: MySlot, numbers: OverCapNumbers, now: number): MySlot {
  return {
    ...base,
    slotPath: 'orgs/o1/units/u1/events/mv/slots/mine',
    eventPath: 'orgs/o1/units/u1/events/mv',
    title: 'Midterm, CS 210',
    courseCode: 'CS 210',
    state: 'moved',
    move: { decideBy: iso(now + 30 * HOUR), numbers },
  };
}

function movedNumbers(state: MockState, now: number): OverCapNumbers {
  return {
    ...state.hours,
    thisShiftMinutes: 120,
    newGradingMaxMinutes: 12 * 60,
    unitLabel: 'your department',
    expiresAt: iso(now + 30 * HOUR),
  };
}
