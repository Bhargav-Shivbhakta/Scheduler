import { DEFAULT_ORG_POLICY, DEFAULT_UNIT_POLICY } from './policy';
import { checkEligibility } from './eligibility';
import type { EligibilityInput } from './eligibility';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from './types';
import type { AssignmentView, BookingView } from './types';

export const TZ = 'America/Los_Angeles';
/** Wed 2027-03-10 18:00 UTC = 10:00 PST. */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const NOW = START - 3 * MS_PER_DAY;

export const emptyBooking: BookingView = {
  assignments: [],
  busy: [],
  enrolledOfferingIds: [],
  pendingSurveyCount: 0,
  activeHold: null,
  holdsToday: 0,
  holdsDayKey: null,
};

export function assignment(startsAt: number, minutes = 90, slotPath = 'slot/a'): AssignmentView {
  return {
    slotPath,
    unitId: 'u1',
    eventId: 'e0',
    startsAt,
    endsAt: startsAt + minutes * MS_PER_MINUTE,
    minutes,
  };
}

/** A claimable input: everything passes. Override fields per test. */
export function baseInput(over: Partial<EligibilityInput> = {}): EligibilityInput {
  return {
    workerId: 'w1',
    isActiveMember: true,
    access: { startsAt: NOW - 30 * MS_PER_DAY, endsAt: START + 30 * MS_PER_DAY },
    booking: emptyBooking,
    slot: {
      path: 'slot/s1',
      state: 'open',
      offeringId: 'off1',
      startsAt: START,
      endsAt: START + 50 * MS_PER_MINUTE,
      creditMinutes: 90,
      holdBy: null,
      holdUntil: null,
    },
    event: { startsAt: START, endsAt: START + 50 * MS_PER_MINUTE, status: 'locked' },
    unitPolicy: DEFAULT_UNIT_POLICY,
    orgPolicy: DEFAULT_ORG_POLICY,
    ledger: { allocatedMinutes: 600, workMinutes: 0 },
    timeZone: TZ,
    now: NOW,
    surveysEnabled: true,
    ...over,
  };
}

/** The refusal reason of a claim, or 'OK'. */
export function reason(i: EligibilityInput): string {
  const r = checkEligibility(i);
  return r.ok ? 'OK' : r.reason;
}

export const slotWith = (p: Partial<EligibilityInput['slot']>): EligibilityInput['slot'] => ({
  ...baseInput().slot,
  ...p,
});

export const day = (n: number): number => START + n * MS_PER_DAY;

export { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_DAY };
