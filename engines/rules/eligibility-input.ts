import { invalidInput } from './errors';
import { validateOrgPolicy, validateUnitPolicy } from './policy';
import type { EligibilityInput } from './eligibility-checks';
import type { BookingView, EventStatus, EventView, SlotState, SlotView } from './types';
import { localDateKey } from './zone';
import { busyBlock, count, flag, instant, interval, list, oneOf, record, text } from './validate';

const EVENT_STATUS: readonly EventStatus[] = [
  'scheduled',
  'locked',
  'changing',
  'cancelled',
  'completed',
];
const SLOT_STATE: readonly SlotState[] = [
  'closed',
  'open',
  'assigned',
  'completed',
  'no_show',
  'cancelled',
];

export function parseEvent(raw: unknown): EventView {
  const e = record('event', raw);
  const [startsAt, endsAt] = interval('The event', e['startsAt'], e['endsAt']);
  return { startsAt, endsAt, status: oneOf('event status', e['status'], EVENT_STATUS) };
}

function parseSlot(raw: unknown): SlotView {
  const s = record('slot', raw);
  const [startsAt, endsAt] = interval('The slot', s['startsAt'], s['endsAt']);
  const holdBy = s['holdBy'] === null ? null : text('holdBy', s['holdBy']);
  const holdUntil = s['holdUntil'] === null ? null : instant('holdUntil', s['holdUntil']);
  return {
    path: text('slot path', s['path']),
    state: oneOf('slot state', s['state'], SLOT_STATE),
    offeringId: text('offeringId', s['offeringId']),
    startsAt,
    endsAt,
    creditMinutes: count('creditMinutes', s['creditMinutes']),
    holdBy,
    holdUntil,
  };
}

function parseAccess(raw: unknown): EligibilityInput['access'] {
  const a = record('access', raw);
  const [startsAt, endsAt] = interval('The access window', a['startsAt'], a['endsAt'], false);
  return { startsAt, endsAt };
}

function parseBooking(raw: unknown): BookingView {
  const b = record('booking', raw);
  const assignments = list('assignments', b['assignments']).map((a) => {
    const r = record('assignment', a);
    interval('An assignment', r['startsAt'], r['endsAt']);
    count('assignment minutes', r['minutes']);
    if (r['bufferMinutes'] !== undefined) count('assignment bufferMinutes', r['bufferMinutes']);
    text('assignment slotPath', r['slotPath']);
    return a as BookingView['assignments'][number];
  });
  list('enrolledOfferingIds', b['enrolledOfferingIds']).forEach((id) => text('offering id', id));
  count('pendingSurveyCount', b['pendingSurveyCount']);
  return {
    ...(b as unknown as BookingView),
    assignments,
    busy: list('busy', b['busy']).map(busyBlock),
  };
}

/**
 * Validates every field a claim check reads and returns a normalized copy. Anything missing,
 * NaN, negative, fractional or of the wrong type throws RulesError INVALID_INPUT (fail closed).
 * Ledger fields have no default: a missing one throws. `surveysEnabled` undefined means off.
 */
// @rule R-CLM-028, R-CLM-030
export function parseEligibilityInput(i: EligibilityInput): EligibilityInput {
  const raw = record('input', i);
  const ledger = record('ledger', raw['ledger']);
  if (raw['surveysEnabled'] !== undefined) flag('surveysEnabled', raw['surveysEnabled']);
  if (raw['mode'] !== undefined) oneOf('mode', raw['mode'], ['claim', 'approval'] as const);
  const unitPolicy = validateUnitPolicy(raw['unitPolicy']);
  const ceiling = raw['hourCeilingMinutes'] === undefined ? undefined : raw['hourCeilingMinutes'];
  const orgPolicy = validateOrgPolicy(raw['orgPolicy'], ceiling as number | undefined);
  const now = instant('now', raw['now']);
  localDateKey(now, raw['timeZone'] as string);
  const slot = parseSlot(raw['slot']);
  const event = parseEvent(raw['event']);
  if (slot.startsAt !== event.startsAt || slot.endsAt !== event.endsAt) {
    throw invalidInput('The slot times must equal the event times.');
  }
  return {
    ...i,
    workerId: text('workerId', raw['workerId']),
    isActiveMember: flag('isActiveMember', raw['isActiveMember']),
    access: parseAccess(raw['access']),
    booking: parseBooking(raw['booking']),
    slot,
    event,
    unitPolicy,
    orgPolicy,
    ledger: {
      allocatedMinutes: count('allocatedMinutes', ledger['allocatedMinutes']),
      workMinutes: count('workMinutes', ledger['workMinutes']),
    },
    now,
  };
}
