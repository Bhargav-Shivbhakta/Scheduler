import { S } from '../../copy';
import { GATE_KEYS, type AdminSession, type OverCapRow } from '../types';
import { HOUR, iso } from './state';
import { ORG_ID, TERM_END, unitPath, type AdminMock } from './admin-state';
import { seedPeople } from './admin-seed-people';

function request(
  n: number,
  now: number,
  over: Partial<OverCapRow> & { name: string; exam: string; due: number; fits: boolean },
): AdminMock['requests'][number] {
  const id = `r${n}`;
  const week = new Date(now);
  const base = {
    id,
    requestPath: `${unitPath('u1')}/overcapRequests/${id}`,
    personId: `p-req-${n}`,
    displayName: over.name,
    examTitle: over.exam,
    weekKey: '2026-W51',
    requestedMinutes: 120,
    reasonCode: 'grading_moved_to_other_week',
    otherCampusJob: 'yes' as const,
    state: 'pending',
    expiresAt: iso(now + over.due),
    version: 1,
    needsOtherCoordinator: false,
    unitId: 'u1',
    numbers: {
      weekStart: iso(Date.UTC(week.getUTCFullYear(), 11, 14)),
      allocatedMinutes: 15 * 60,
      proctoringMinutes: 7 * 60,
      limitMinutes: 20 * 60,
      maxGradingMinutes: 13 * 60,
      approvable: over.fits,
    },
  };
  const { name: _n, exam: _e, due: _d, fits: _f, ...rest } = over;
  void [_n, _e, _d, _f];
  return { ...base, ...rest };
}

function seedRequests(now: number): AdminMock['requests'] {
  return [
    request(1, now, { name: 'Avery Quinn', exam: 'Midterm 1, CS 150', due: 3 * HOUR, fits: true }),
    request(2, now, {
      name: 'Blake Rowan',
      exam: 'Quiz, CS 107',
      due: 20 * 60_000,
      fits: false,
      otherCampusJob: 'no',
      reasonCode: 'no_grading_assigned',
    }),
    request(3, now, {
      name: 'Casey Lark',
      exam: 'Final, CS 096',
      due: 9 * HOUR,
      fits: true,
      needsOtherCoordinator: true,
    }),
  ];
}

const seedGate = (open: boolean) =>
  GATE_KEYS.map((key) => ({
    key,
    done: !open || (key !== 'chairNotifiedAt' && key !== 'shadowConfirmedAt'),
    date: !open && (key === 'chairNotifiedAt' || key === 'shadowConfirmedAt') ? '2026-12-01' : null,
  }));

const IN_UNIT = (unit: string, name: string) => ({ id: unit, name });

/** The seeded coordinator and admin data: all names, rooms and addresses are generated. */
export function seedAdmin(
  now: number,
  who: AdminSession | undefined,
  scenarios: readonly string[] = [],
): AdminMock {
  return {
    who,
    requests: seedRequests(now),
    ...seedPeople(now),
    testers: [
      {
        pid: 'p-t1',
        email: 'tester.one@example.edu',
        roles: [{ unitId: 'u1', roles: ['worker'] }],
        agreed: true,
        consentRecordedAt: '2026-12-10',
        invitedAt: '2026-12-09T18:00:00.000Z',
      },
      {
        pid: 'p-t2',
        email: 'tester.two@example.edu',
        roles: [{ unitId: 'u1', roles: ['host'] }],
        agreed: false,
        consentRecordedAt: '2026-12-11',
        invitedAt: '2026-12-11T18:00:00.000Z',
      },
    ],
    gate: seedGate(scenarios.includes('gateIncomplete')),
    jobs: [],
    trialEndsOn: '2027-03-31',
    gateIncomplete: scenarios.includes('gateIncomplete'),
    slowCommit: scenarios.includes('slowCommit'),
    refusedFile: scenarios.includes('refusedFile'),
    noNumbers: scenarios.includes('noNumbers'),
    enrolmentPending: scenarios.includes('enrolmentPending'),
    audit: [],
    disclosures: [],
    csvLog: [],
    addLog: [],
    uploads: 0,
    noticeText: S.admin.summary.notice,
  };
}

/** The sessions the mock sign-in can start: one per kind of person (R-UX-080). */
export function adminSessionFor(role: string, kind: string): AdminSession | undefined {
  const orgKind = kind === 'trial' || kind === 'demo' ? kind : 'live';
  const u1 = IN_UNIT('u1', 'Computer Science');
  const u2 = IN_UNIT('u2', 'Mathematics');
  const base = {
    orgId: ORG_ID,
    orgKind,
    ...(orgKind === 'trial' ? { trialEndsOn: '2027-03-31' } : {}),
  } as const;
  switch (role) {
    case 'coordinator':
      return { ...base, roles: ['unit_admin'], units: [u1] };
    case 'coordinator2':
      return { ...base, roles: ['unit_admin'], units: [u1, u2] };
    case 'multi':
      return { ...base, roles: ['worker', 'unit_admin'], units: [u1] };
    case 'orgadmin':
      return { ...base, roles: ['org_admin'], units: [] };
    case 'owner':
      return { ...base, orgKind: 'trial', roles: ['platform_owner'], units: [] };
    case 'records':
      return { ...base, roles: [], units: [], recordsOnly: true };
    case 'professor':
      return { ...base, roles: ['host'], units: [] };
    default:
      return orgKind === 'live' ? undefined : { ...base, roles: ['worker'], units: [] };
  }
}

export { TERM_END };
