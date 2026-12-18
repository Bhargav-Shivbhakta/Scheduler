import { endExclusive } from '../access-time';
import type { ExamRow } from '../types';
import { HOUR, iso } from './state';
import { TERM_END, unitPath, type AdminMock } from './admin-state';

const day = (ms: number, add: number): string =>
  new Date(ms + add * 24 * HOUR).toISOString().slice(0, 10);

function walkIns(now: number): AdminMock['walkIns'] {
  const row = (n: number, due: number, notEligible: boolean, exam: string) => ({
    subPath: `${unitPath('u1')}/substitutions/e${n}_s${n}`,
    examTitle: exam,
    absentName: ['Casey Lark', 'Devon Marsh', 'Eden Pike'][n - 1] ?? 'Casey Lark',
    walkInName: ['Drew Fenn', 'Flynn Oak', 'Gray Vale'][n - 1] ?? 'Drew Fenn',
    recordedAt: iso(now - 2 * HOUR),
    dueAt: iso(now + due),
    state: 'pending' as const,
    notEligible,
    unitId: 'u1',
  });
  return [
    row(1, 20 * HOUR, false, 'Midterm, CS 210'),
    row(2, 10 * HOUR, true, 'Quiz, CS 107'),
    row(3, -3 * HOUR, false, 'Final, CS 096'),
  ];
}

function attention(now: number): AdminMock['attention'] {
  const day = 24 * HOUR;
  const item = (
    n: number,
    kind: AdminMock['attention'][number]['kind'],
    ageDays: number,
    exam: string | null,
    isa: string | null,
    own = false,
  ) => ({
    itemPath: `${unitPath('u1')}/attention/${kind}_t${n}`,
    kind,
    targetPath: `${unitPath('u1')}/events/e${n}/slots/s${n}`,
    createdAt: iso(now - ageDays * day),
    lastSeenAt: iso(now - HOUR),
    status: 'open' as const,
    examTitle: exam,
    examStartsAt: exam === null ? null : iso(now - (ageDays + 1) * day),
    displayName: isa,
    unitId: 'u1',
    own,
  });
  return [
    item(1, 'H-13', 2, 'Final, CS 096', 'Casey Lark'),
    item(2, 'H-14', 1, 'Quiz, CS 107', 'Devon Marsh'),
    item(3, 'H-17', 3, 'Midterm 1, CS 150', 'Avery Quinn'),
    item(4, 'H-16', 1, 'Midterm, CS 210', 'Blake Rowan'),
    item(5, 'H-18', 4, null, null),
    item(6, 'H-15', 31, 'Final, CS 150', 'Eden Pike'),
    item(7, 'H-13', 5, 'Quiz, CS 220', 'The coordinator', true),
  ];
}

const SET_BY = {
  term: { role: 'import', displayName: null },
  temporary: { role: 'coordinator', displayName: 'Casey Lark' },
} as const;

function members(now: number): AdminMock['members'] {
  const m = (n: number, name: string, kind: 'term' | 'temporary', endsOn: string | null) => ({
    membershipPath: `${unitPath('u1')}/memberships/p-m${n}`,
    personId: `p-m${n}`,
    displayName: name,
    role: 'worker' as const,
    kind,
    startsAt: iso(now - 30 * 24 * HOUR),
    endsAt: endsOn === null ? null : endExclusive(endsOn, 'America/Los_Angeles'),
    active: true,
    recordsOnly: false,
    version: 1,
    futureShifts: 2,
    setBy: SET_BY[kind],
    unitId: 'u1',
  });
  return [
    m(1, 'Avery Quinn', 'term', '2027-05-21'),
    m(2, 'Blake Rowan', 'term', '2027-05-21'),
    m(3, 'Casey Lark', 'term', null),
    m(4, 'Harper Dune', 'temporary', day(now, 6)),
    m(5, 'Indy Moss', 'temporary', day(now, 40)),
    {
      ...m(6, 'Jules Hart', 'term', '2027-05-21'),
      active: false,
      recordsOnly: true,
      removedInTerm: 't1',
    },
  ];
}

function exams(now: number): AdminMock['exams'] {
  const e = (
    n: number,
    title: string,
    startH: number,
    state: ExamRow['state'],
    filled: number,
  ) => ({
    eventPath: `${unitPath('u1')}/events/e${n}`,
    title,
    startsAt: iso(now + startH * HOUR),
    endsAt: iso(now + (startH + 2) * HOUR),
    state,
    courseCode: title.split(', ')[1] ?? '',
    rooms: ['GMCS 333'],
    requiredSlots: 3,
    filledSlots: filled,
    canEdit: state === 'draft' || state === 'locked',
    unitId: 'u1',
  });
  return [
    e(1, 'Midterm, CS 210', 72, 'locked', 2),
    e(2, 'Quiz, CS 107', 5, 'frozen', 3),
    e(3, 'Final, CS 096', 300, 'draft', 0),
    e(4, 'Lab practical, CS 096', 100, 'cancelled', 0),
  ];
}

export function seedPeople(now: number) {
  return {
    walkIns: walkIns(now),
    attention: attention(now),
    members: members(now),
    exams: exams(now),
  };
}

export { TERM_END };
