import { API_CODE_FOR_REASON, checkEligibility } from '../rules';
import type { Eligibility, EligibilityInput, SlotState as RulesSlotState } from '../rules';
import { BookingError } from './errors';
import type { Env, PersonState } from './load';
import { requireInstant } from './validate';

/** `checked_in` is a held slot too; Rules knows six states and treats it as `assigned`. */
function rulesState(state: Env['slot']['state']): RulesSlotState {
  return state === 'checked_in' ? 'assigned' : state;
}

export interface EligibilityOptions {
  readonly now: number;
  /** Whether a pending survey blocks (claims) or not (holds and admin rechecks). */
  readonly surveyGate: boolean;
  readonly mode?: 'claim' | 'approval';
}

/** Builds the one input object `checkEligibility` takes from what the transaction read. */
export function eligibilityInput(
  env: Env,
  p: PersonState,
  o: EligibilityOptions,
): EligibilityInput {
  const { slot, assignment, event } = env;
  const holdUntil = slot.holdUntil === null ? null : requireInstant(slot.holdUntil, 'hold end');
  return {
    workerId: p.pid,
    isActiveMember: p.isMember,
    booking: {
      assignments: p.booking.assignments,
      busy: p.booking.busyIntervals,
      enrolledOfferingIds: p.booking.enrolledOfferingIds,
      pendingSurveyCount: p.booking.pendingSurveyCount,
      activeHold: p.booking.activeHold,
      holdsToday: p.booking.holdsToday,
      holdsDayKey: p.booking.holdsDayKey,
    },
    slot: {
      path: env.slotPath,
      state: rulesState(slot.state),
      offeringId: slot.offeringId,
      startsAt: requireInstant(slot.startsAt, 'slot start'),
      endsAt: requireInstant(slot.endsAt, 'slot end'),
      creditMinutes: slot.creditMinutes,
      holdBy: assignment.holdBy,
      holdUntil,
    },
    event: { startsAt: event.startsAt, endsAt: event.endsAt, status: event.status },
    unitPolicy: env.unitPolicy,
    orgPolicy: env.orgPolicy,
    ledger: p.ledger,
    timeZone: env.timeZone,
    now: o.now,
    surveysEnabled: o.surveyGate && env.surveysEnabled,
    ...(env.ceilingMinutes === undefined ? {} : { hourCeilingMinutes: env.ceilingMinutes }),
    ...(o.mode === undefined ? {} : { mode: o.mode }),
  };
}

/** Runs Rules and throws the API error for a refusal (every reason goes through the T-17 map). */
export function requireEligible(input: EligibilityInput): Extract<Eligibility, { ok: true }> {
  const result = checkEligibility(input);
  if (result.ok) return result;
  const api = API_CODE_FOR_REASON[result.reason];
  throw new BookingError(api.code, 'This slot cannot be claimed.', api.reason);
}
