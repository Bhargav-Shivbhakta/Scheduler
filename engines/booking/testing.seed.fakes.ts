import {
  DAY,
  EVENT_PATH,
  NOW,
  ORG,
  START,
  END,
  UNIT,
  UNIT_PATH,
  bookingOf,
  iso,
  slotPath,
} from './testing.consts.fakes';
import type { FakeStore } from './testing.store.fakes';

export const emptyBooking = (over: Record<string, unknown> = {}) => ({
  assignments: [],
  busyIntervals: [],
  enrolledOfferingIds: [],
  pendingSurveyCount: 0,
  activeHold: null,
  pending: [],
  holdsDayKey: null,
  holdsToday: 0,
  version: 1,
  updatedAt: iso(NOW - DAY),
  updatedBy: 'import',
  ...over,
});

export const eventDoc = (over: Record<string, unknown> = {}) => ({
  offeringId: 'off1',
  unitId: UNIT,
  hostIds: ['h1'],
  kind: 'midterm',
  startsAt: iso(START),
  endsAt: iso(END),
  locationIds: ['r1'],
  inPerson: true,
  headcount: 40,
  requestedExtraSlots: 0,
  requiredSlots: 2,
  creditMinutes: 90,
  shortNotice: false,
  status: 'locked',
  lockAt: iso(START - 7 * DAY),
  lockedAt: iso(START - 7 * DAY),
  alertsSent: [],
  changingSince: null,
  cancelling: false,
  cancelReason: null,
  version: 3,
  createdAt: iso(NOW - 10 * DAY),
  updatedAt: iso(NOW - 4 * DAY),
  updatedBy: 'system',
  ...over,
});

export const slotDoc = (over: Record<string, unknown> = {}) => ({
  state: 'open',
  unitId: UNIT,
  eventId: 'e1',
  offeringId: 'off1',
  startsAt: iso(START),
  endsAt: iso(END),
  locationIds: ['r1'],
  held: false,
  creditMinutes: 90,
  closeOutBlocked: false,
  checkInClosesAt: iso(START + 10 * 60_000),
  version: 1,
  createdAt: iso(NOW - 10 * DAY),
  updatedAt: iso(NOW - 4 * DAY),
  updatedBy: 'system',
  ...over,
});

/** A worker window that is open for every test date. */
export const OPEN_ACCESS = {
  startsAt: '2020-01-01T00:00:00.000Z',
  endsAt: '2099-01-01T00:00:00.000Z',
  kind: 'term',
  termIds: [],
  setBy: 'import',
  noticeSentFor: null,
} as const;

/** The organization's and the unit's policies used by the booking tests. */
function seedPolicies(store: FakeStore): void {
  store.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  store.seed(`${UNIT_PATH}/policies/current`, {
    tiers: [{ maxHeadcount: null, slots: 1 }],
    weeklyClaimCap: 3,
    dailyShiftCap: 1,
    lockDays: 7,
    alertHours: [72, 48, 24],
    bufferMinutes: 15,
    roundToMinutes: 30,
    lateDropHours: 24,
    surveyGate: true,
    checkInWindow: 15,
  });
}

/** One organization, one unit, an offering, a locked event with `slots` open slots and workers. */
export function seedWorld(store: FakeStore, workers: string[], slots = 2): void {
  store.seed(`orgs/${ORG}`, { slug: 'a', status: 'active' });
  store.seed(`orgs/${ORG}/public/profile`, { name: 'Org', timezone: 'America/Los_Angeles' });
  seedPolicies(store);
  store.seed(`${UNIT_PATH}/offerings/off1`, {
    termId: 't1',
    hostIds: ['h1'],
    pattern: [],
    locationId: 'r1',
    enrollment: 40,
  });
  store.seed(EVENT_PATH, eventDoc({ requiredSlots: slots }));
  for (let n = 1; n <= slots; n += 1) store.seed(slotPath(n), slotDoc());
  store.seedMember(`${UNIT_PATH}/memberships/h1`, { roles: ['host'], active: true });
  store.seedMember(`${UNIT_PATH}/memberships/a1`, { roles: ['unit_admin'], active: true });
  for (const w of workers) seedWorker(store, w);
}

function seedWorker(store: FakeStore, w: string): void {
  store.seedMember(`${UNIT_PATH}/memberships/${w}`, {
    roles: ['worker'],
    workerAccess: OPEN_ACCESS,
    active: true,
    defaultGradingMinutesPerWeek: 600,
  });
  store.seed(bookingOf(w), emptyBooking());
  seedConfirmation(store, w);
}

/** The worker's own "not enrolled" yes for offering `off1` in term `t1` (P-42). */
export function seedConfirmation(store: FakeStore, pid: string, offering = 'off1', term = 't1') {
  store.seed(`orgs/${ORG}/people/${pid}/enrolmentConfirmations/${offering}__${term}`, {
    offeringId: offering,
    termId: term,
    confirmedAt: iso(NOW - DAY),
    textVersion: 'enrol-v1',
    category: 'enrolmentConfirmation',
  });
}

/** A hold on a slot as Booking writes it: the public slot is `held`, the holder is server-only. */
export function seedHold(
  store: FakeStore,
  slot: string,
  holderId: string,
  until: number,
  requestId: string | null = null,
): void {
  store.seed(slot, { ...store.at(slot), held: true });
  store.seed(`${slot}/private/hold`, { holderId, until, requestId });
}
