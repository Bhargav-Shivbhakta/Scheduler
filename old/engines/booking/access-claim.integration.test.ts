import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import {
  bookingOf,
  codeOf,
  ctxOf,
  emptyBooking,
  errorOf,
  iso,
  makeWorld,
  personOf,
  slotPath,
  START,
  UNIT_PATH,
} from './testing.fakes';

const w1 = ctxOf('w1');
const MIN = 60_000;
/** The seeded slot is 18:00 to 18:50 with 90 credited minutes, so its credited end is START + 90 min. */
const CREDITED_END = START + 90 * MIN;

function member(w: ReturnType<typeof makeWorld>, access: Record<string, unknown> | undefined) {
  w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: 600,
    ...(access === undefined ? {} : { workerAccess: access }),
  });
}
const window = (startsAt: number, endsAt: number, kind = 'term') => ({
  startsAt: iso(startsAt),
  endsAt: iso(endsAt),
  kind,
  termIds: [],
  setBy: kind === 'term' ? 'import' : 'coordinator',
  noticeSentFor: null,
});

describe('claims and the worker access window (1/2)', () => {
  it('[R-CLM-040] a shift whose credited end is exactly the access end is claimed', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, CREDITED_END));
    expect(await claimSlot(w1, slotPath(1), w.runtime)).toMatchObject({ state: 'assigned' });
  });

  it('[R-CLM-040] one minute later is refused with ACCESS_ENDS and the date to show', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, CREDITED_END - MIN));
    const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'ACCESS_ENDS' });
    expect((e as { details?: unknown }).details).toEqual({ endsAt: iso(CREDITED_END - MIN) });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  });

  it('[R-CLM-040] a shift that starts before access starts is refused with ACCESS_NOT_STARTED', async () => {
    const w = makeWorld();
    member(w, window(START + MIN, START + 30 * 86_400_000));
    const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'ACCESS_NOT_STARTED' });
    expect((e as { details?: unknown }).details).toEqual({ startsAt: iso(START + MIN) });
  });

  it('[R-ACC-030] a worker membership with no window is RECORD_INVALID, never allowed', async () => {
    const w = makeWorld();
    member(w, undefined);
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    member(w, { startsAt: 'soon', endsAt: 'later' });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
  });
});

/** The enrolment question's answer: the courses that were asked, whatever the answer was. */
const answered = (w: ReturnType<typeof makeWorld>, ids: string[]) =>
  w.store.seed(`${personOf('w1')}/enrollmentAnswers/t1`, { offeringIds: ids });

describe('claims and the worker access window (2/3)', () => {
  it('[R-ACC-037] a temporary worker with no enrolment answer is refused with ENROLLMENT_UNANSWERED', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, START + 86_400_000, 'temporary'));
    w.store.docs.delete(bookingOf('w1'));
    const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
    expect(e).toMatchObject({
      code: 'ENROLLMENT_UNANSWERED',
      message: "Answer the course question first, so you're never offered a course you're taking.",
    });
  });

  it('[R-ACC-037] once the answer has created the booking record, the temporary worker can claim', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, START + 86_400_000, 'temporary'));
    w.store.seed(bookingOf('w1'), emptyBooking());
    answered(w, ['off1']);
    expect(await claimSlot(w1, slotPath(1), w.runtime)).toMatchObject({ state: 'assigned' });
  });
});

describe('claims and the worker access window (3/3)', () => {
  it('[R-ACC-037] a course added after the answer is asked again, even with a booking record', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, START + 86_400_000, 'temporary'));
    w.store.seed(bookingOf('w1'), emptyBooking());
    answered(w, ['other']);
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('ENROLLMENT_UNANSWERED');
  });

  it('[R-ACC-037] a booking record with no answer, or an unreadable one, still asks the question', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, START + 86_400_000, 'temporary'));
    w.store.seed(bookingOf('w1'), emptyBooking());
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('ENROLLMENT_UNANSWERED');
    w.store.seed(`${personOf('w1')}/enrollmentAnswers/t1`, { offeringIds: 'off1' });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('ENROLLMENT_UNANSWERED');
  });

  it('[R-ACC-037] a "yes" for the offering keeps the course out of the worker\'s shifts', async () => {
    const w = makeWorld();
    member(w, window(START - 86_400_000, START + 86_400_000, 'temporary'));
    w.store.seed(bookingOf('w1'), emptyBooking({ enrolledOfferingIds: ['off1'] }));
    answered(w, ['off1']);
    expect(await errorOf(claimSlot(w1, slotPath(1), w.runtime))).toMatchObject({
      reason: 'ENROLLED_IN_OFFERING',
    });
  });
});
