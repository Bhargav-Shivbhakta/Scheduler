import { endExclusive } from '../access-time';
import { HOUR, iso } from './state';
import { ORG_ID, TERM_END, unitPath, type AdminMock } from './admin-state';

const day = (ms: number, add: number): string =>
  new Date(ms + add * 24 * HOUR).toISOString().slice(0, 10);

function walkIns(now: number): AdminMock['walkIns'] {
  const row = (n: number, due: number, notEligible: boolean, exam: string) => ({
    walkInPath: `${unitPath('u1')}/events/e${n}/substitutions/w${n}`,
    examTitle: exam,
    absentName: ['Casey Lark', 'Devon Marsh', 'Eden Pike'][n - 1] ?? 'Casey Lark',
    walkInName: ['Drew Fenn', 'Flynn Oak', 'Gray Vale'][n - 1] ?? 'Drew Fenn',
    recordedAt: iso(now - 2 * HOUR),
    dueAt: iso(now + due),
    state: 'pending' as const,
    notEligible,
    version: 1,
    futureShifts: 2,
    unitId: 'u1',
  });
  return [
    row(1, 20 * HOUR, false, 'Midterm, CS 210'),
    row(2, 10 * HOUR, true, 'Quiz, CS 107'),
    row(3, -3 * HOUR, false, 'Final, CS 096'),
  ];
}

function attention(now: number): AdminMock['attention'] {
  const item = (n: number, kind: AdminMock['attention'][number]['kind'], due: number | null) => ({
    itemPath: `${unitPath('u1')}/attention/a${n}`,
    kind,
    dueAt: due === null ? null : iso(now + due),
    unitId: 'u1',
  });
  return [
    item(1, 'not_run', -2 * HOUR),
    item(2, 'walkin', 12 * HOUR),
    item(3, 'over_cap', 5 * HOUR),
    item(4, 'checkin_review', 30 * HOUR),
    item(5, 'mismatch', null),
    item(6, 'contest', 40 * HOUR),
  ];
}

function members(now: number): AdminMock['members'] {
  const m = (n: number, name: string, kind: 'term' | 'temporary', endsOn: string | null) => ({
    membershipPath: `orgs/${ORG_ID}/memberships/m${n}`,
    personId: `p-m${n}`,
    displayName: name,
    role: 'worker' as const,
    kind,
    startsAt: iso(now - 30 * 24 * HOUR),
    endsAt: endsOn === null ? null : endExclusive(endsOn, 'America/Los_Angeles'),
    active: true,
    version: 1,
    futureShifts: 2,
    unitId: 'u1',
  });
  return [
    m(1, 'Avery Quinn', 'term', '2027-05-21'),
    m(2, 'Blake Rowan', 'term', '2027-05-21'),
    m(3, 'Casey Lark', 'term', null),
    m(4, 'Harper Dune', 'temporary', day(now, 6)),
    m(5, 'Indy Moss', 'temporary', day(now, 40)),
    { ...m(6, 'Jules Hart', 'term', '2027-05-21'), active: false, removedInTerm: 't1' },
  ];
}

function exams(now: number): AdminMock['exams'] {
  const e = (n: number, title: string, startH: number, canEdit: boolean) => ({
    eventPath: `${unitPath('u1')}/events/e${n}`,
    title,
    startsAt: iso(now + startH * HOUR),
    endsAt: iso(now + (startH + 2) * HOUR),
    canEdit,
    unitId: 'u1',
  });
  return [
    e(1, 'Midterm, CS 210', 72, true),
    e(2, 'Quiz, CS 107', 5, false),
    e(3, 'Final, CS 096', 300, true),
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
