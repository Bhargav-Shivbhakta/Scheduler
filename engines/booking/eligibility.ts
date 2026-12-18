import { API_CODE_FOR_REASON, checkEligibility } from '../rules';
import type { Eligibility, EligibilityInput, SlotState as RulesSlotState } from '../rules';
import { BookingError } from './errors';
import type { Env, PersonState } from './load';
import { countedPending } from './overcap/booking-doc';
import { requireInstant } from './validate';

/** `checked_in` and `unconfirmed` are held slots too; Rules knows six states and reads them as `assigned`. */
function rulesState(state: Env['slot']['state']): RulesSlotState {
  return state === 'checked_in' || state === 'unconfirmed' ? 'assigned' : state;
}

export interface EligibilityOptions {
  readonly now: number;
  /** Whether a pending survey blocks (claims) or not (holds and admin rechecks). */
  readonly surveyGate: boolean;
  /** `approval` re-runs every check except the soft hour limit (a coordinator's approval). */
  readonly mode?: 'approval';
}

/** Stands in for the holder of a slot that an over-limit request holds: never a real person. */
export const REQUEST_HOLDER = '#request';

/** Who holds the slot and until when, as Rules reads it; an over-limit request holds for no real person. */
function holdView(env: Env): { holdBy: string | null; holdUntil: number | null } {
  const h = env.hold;
  if (h === undefined) return { holdBy: null, holdUntil: null };
  return { holdBy: h.requestId === null ? h.holderId : REQUEST_HOLDER, holdUntil: h.until };
}

/** Builds the one input object `checkEligibility` takes from what the transaction read. */
export function eligibilityInput(
  env: Env,
  p: PersonState,
  o: EligibilityOptions,
): EligibilityInput {
  const { slot, event } = env;
  return {
    workerId: p.pid,
    isActiveMember: p.isMember,
    access: p.access,
    booking: {
      // A live request counts like a claim for caps and time conflicts (R-HRS-057).
      assignments: [...p.booking.assignments, ...countedPending(p.booking, o.now)],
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
      ...holdView(env),
    },
    event: { startsAt: event.startsAt, endsAt: event.endsAt, status: event.status },
    unitPolicy: env.unitPolicy,
    orgPolicy: env.orgPolicy,
    ledger: p.ledger,
    timeZone: env.timeZone,
    now: o.now,
    surveysEnabled: o.surveyGate && env.surveysEnabled,
    ...(o.mode === undefined ? {} : { mode: o.mode }),
    ...(env.ceilingMinutes === undefined ? {} : { hourCeilingMinutes: env.ceilingMinutes }),
  };
}

/** The date the app shows with an access refusal: when access starts or ends (the worker's own dates). */
function accessDetails(
  reason: string,
  input: EligibilityInput,
): Record<string, string> | undefined {
  if (reason === 'ACCESS_ENDS') return { endsAt: new Date(input.access.endsAt).toISOString() };
  if (reason === 'ACCESS_NOT_STARTED')
    return { startsAt: new Date(input.access.startsAt).toISOString() };
  return undefined;
}

/** Runs Rules and throws the API error for a refusal (every reason goes through the T-17 map). */
export function requireEligible(input: EligibilityInput): Extract<Eligibility, { ok: true }> {
  const result = checkEligibility(input);
  if (result.ok) return result;
  const api = API_CODE_FOR_REASON[result.reason];
  throw new BookingError(
    api.code,
    'This slot cannot be claimed.',
    api.reason,
    accessDetails(result.reason, input),
  );
}
