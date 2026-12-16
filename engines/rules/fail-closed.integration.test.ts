import { expect, it } from 'vitest';
import { checkHold } from './hold';
import { decideOverCap } from './overcap';
import { DAY, FakeWorker, lockEvent, postEvent, slotOf } from './testing.fakes';

const MON = Date.UTC(2027, 2, 8, 18, 0);
const open = (id: string) =>
  lockEvent(
    postEvent({ id, startsAt: MON, lengthMinutes: 50, headcount: 20, now: MON - 10 * DAY }),
  );

it('[R-CLM-029] a hold is refused when the claim itself would be refused', () => {
  const e = open('hd');
  const w = new FakeWorker('w1', 600, {
    enrolledOfferingIds: [e.offeringId],
    pendingSurveyCount: 1,
  });
  const eligibility = w.claim(e, slotOf(e), MON - 2 * DAY);
  expect(eligibility).toEqual({ ok: false, reason: 'ENROLLED_IN_OFFERING' });
  const hold = checkHold({
    slotPath: slotOf(e).path,
    eventStartsAt: MON,
    pendingSurveyCount: 1,
    surveysEnabled: true,
    eligibility,
    activeHold: null,
    holdsToday: 0,
    holdsDayKey: null,
    timeZone: 'America/Los_Angeles',
    now: MON - 2 * DAY,
  });
  expect(hold).toEqual({ ok: false, code: 'HOLD_NOT_ALLOWED', reason: 'NOT_ELIGIBLE' });
});

it('[R-CLM-030] malformed input never yields an allowed result in any decision', () => {
  const e = open('bad');
  const w = new FakeWorker('w1');
  expect(() => w.claim(e, { ...slotOf(e), creditMinutes: Number.NaN }, MON - DAY)).toThrow();
  expect(() => w.claim(e, slotOf(e), Number.NaN)).toThrow();
  const bad = new FakeWorker('w2', 600, { pendingSurveyCount: undefined as never });
  expect(() => bad.claim(e, slotOf(e), MON - DAY)).toThrow();
  expect(() => decideOverCap({ allocatedMinutes: -1 } as never)).toThrow();
});
