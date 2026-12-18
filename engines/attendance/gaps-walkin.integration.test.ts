import { expect, it } from 'vitest';
import {
  auditDocs,
  bookingOf,
  codeOf,
  ledgerOf,
  slotPath,
  START,
  MIN,
  UNIT_PATH,
} from './testing.fakes';
import { SUB, decide, request, world } from './testing.walkin.fakes';

const refusedReasons = (w: ReturnType<typeof world>) =>
  auditDocs(w.store)
    .filter((a) => a['action'] === 'attendance.walkInRefused')
    .map((a) => a['reason']);

const refusal = async (w: ReturnType<typeof world>) => {
  try {
    await request(w);
    return 'OK';
  } catch (e) {
    return String((e as { code?: string }).code);
  }
};

it('[R-CHK-038] a walk-in with no booking record is not eligible', async () => {
  const w = world();
  w.store.seed(bookingOf('w3'), undefined as never);
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['NO_BOOKING_RECORD']);
});

it('[R-CHK-038] a walk-in whose booking record is unreadable is refused, not guessed', async () => {
  const w = world();
  w.store.seed(bookingOf('w3'), { broken: true });
  expect(await refusal(w)).toBe('RECORD_INVALID');
  expect(refusedReasons(w)).toEqual([]);
});

it('[R-CHK-038] a walk-in who would pass the soft hour limit is not eligible', async () => {
  const w = world();
  w.store.seed(ledgerOf('w3'), {
    allocatedByUnit: { u1: 600 },
    workMinutes: 500,
    entries: [{ slotPath: slotPath(9), unitId: 'u1', minutes: 500 }],
    version: 1,
  });
  w.store.seed('orgs/o1/policy/current', {
    softWeeklyMinutes: 1140,
    hardWorkWeeklyMinutes: 1140,
    workweekStartDay: 1,
  });
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['HOUR_CAP_SOFT']);
});

it('[R-CHK-039] a request whose slot moved on before the decision cannot be approved', async () => {
  const w = world();
  await request(w);
  w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'assigned' });
  w.clock = START + 6 * MIN;
  expect(await codeOf(decide(w, 'approve', true))).toBe('SLOT_STATE');
  expect(w.store.at(SUB)).toMatchObject({ status: 'pending' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
});

const OPEN = {
  startsAt: '2020-01-01T00:00:00.000Z',
  endsAt: '2099-01-01T00:00:00.000Z',
  kind: 'term',
  termIds: [],
  setBy: 'import',
  noticeSentFor: null,
} as const;
const member = (w: ReturnType<typeof world>, over: Record<string, unknown>) =>
  w.store.seedMember(`${UNIT_PATH}/memberships/w3`, {
    roles: ['worker'],
    workerAccess: OPEN,
    active: true,
    defaultGradingMinutesPerWeek: 600,
    ...over,
  });
const access = (over: Record<string, unknown>) => ({ ...OPEN, ...over });

it('[R-EXM-043] a walk-in whose access ended before the shift ends is refused, as a claim is', async () => {
  const w = world();
  member(w, { workerAccess: access({ endsAt: new Date(START + 10 * MIN).toISOString() }) });
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['ACCESS_ENDS']);
});

it('[R-EXM-043] a records-only walk-in (access ended long ago) is refused', async () => {
  const w = world();
  member(w, { workerAccess: access({ endsAt: '2027-01-01T00:00:00.000Z' }) });
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['ACCESS_ENDS']);
});

it('[R-EXM-043] a walk-in whose access starts after the shift began is refused', async () => {
  const w = world();
  member(w, { workerAccess: access({ startsAt: new Date(START + MIN).toISOString() }) });
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['ACCESS_NOT_STARTED']);
});

it('[R-EXM-043] a person with no worker role, or an inactive one, is refused', async () => {
  const w = world();
  member(w, { roles: ['host'] });
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  const x = world();
  member(x, { active: false });
  expect(await refusal(x)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['NOT_MEMBER']);
});

it('[R-EXM-043] a temporary worker inside their window is allowed, and the decision checks the window again', async () => {
  const w = world();
  const temporary = access({
    kind: 'temporary',
    startsAt: new Date(START - 86_400_000).toISOString(),
    endsAt: new Date(START + 86_400_000).toISOString(),
  });
  member(w, { workerAccess: temporary });
  expect(await refusal(w)).toBe('ENROLLMENT_UNANSWERED');
  w.store.seed('orgs/o1/people/w3/enrollmentAnswers/t1', { offeringIds: ['off1'] });
  expect(await refusal(w)).toBe('OK');
  member(w, { workerAccess: { ...temporary, endsAt: new Date(START + 10 * MIN).toISOString() } });
  w.clock = START + 6 * MIN;
  expect(await codeOf(decide(w, 'approve', true))).toBe('WALKIN_NOT_ELIGIBLE');
});
