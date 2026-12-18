import type { MemoryFirestore } from './memory-firestore.fakes';

export const ORG = 'o1';
export const UNIT_PATH = `orgs/${ORG}/units/u1`;
export const EVENT_PATH = `${UNIT_PATH}/events/e1`;
export const SLOT_PATH = `${EVENT_PATH}/slots/s1`;
/** Wed 2027-03-10 18:00 UTC = 10:00 Pacific. */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const stamp = { createdAt: iso(START - 20 * 24 * HOUR), updatedAt: iso(START - 9 * 24 * HOUR) };

const booking = (over: Record<string, unknown> = {}) => ({
  assignments: [],
  busyIntervals: [],
  enrolledOfferingIds: [],
  pendingSurveyCount: 0,
  pending: [],
  activeHold: null,
  holdsDayKey: null,
  holdsToday: 0,
  version: 1,
  updatedAt: stamp.updatedAt,
  updatedBy: 'import',
  ...over,
});

const slot = (n: number) => ({
  state: 'open',
  unitId: 'u1',
  eventId: 'e1',
  offeringId: 'off1',
  startsAt: iso(START),
  endsAt: iso(START + HOUR),
  locationIds: ['r1'],
  held: false,
  creditMinutes: 90,
  closeOutBlocked: false,
  checkInClosesAt: iso(START + 600_000),
  version: n,
  ...stamp,
  updatedBy: 'system',
});

/** A worker window that is open for every test date (T2-014). */
const OPEN_WINDOW = {
  startsAt: '2020-01-01T00:00:00.000Z',
  endsAt: '2099-01-01T00:00:00.000Z',
  kind: 'term',
  termIds: [],
  setBy: 'import',
  noticeSentFor: null,
};

/** A person with a membership in the unit, a person record and an address on record. */
export function person(db: MemoryFirestore, pid: string, roles: string[], active = true) {
  db.seed(`${UNIT_PATH}/memberships/${pid}`, {
    orgId: ORG,
    personId: pid,
    roles,
    ...(roles.includes('worker') ? { workerAccess: OPEN_WINDOW } : {}),
    active,
    defaultGradingMinutesPerWeek: 600,
  });
  db.seed(`orgs/${ORG}/people/${pid}`, { status: 'active', emailLower: `${pid}@u.test` });
}

const policies = (db: MemoryFirestore): void => {
  db.seed(`orgs/${ORG}`, { slug: 'a', status: 'active' });
  db.seed(`orgs/${ORG}/public/profile`, { name: 'Org', timezone: 'America/Los_Angeles' });
  db.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  db.seed(`${UNIT_PATH}/policies/current`, {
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
};

const offering = (db: MemoryFirestore): void => {
  db.seed(`${UNIT_PATH}/offerings/off1`, {
    termId: 't1',
    hostIds: ['h1'],
    pattern: [],
    locationId: 'r1',
    enrollment: 40,
    subject: 'CS',
    catalog: '160',
  });
  db.seed(`orgs/${ORG}/locations/r1`, { name: 'GMCS 333' });
};

const lockedEvent = (db: MemoryFirestore): void => {
  db.seed(EVENT_PATH, {
    offeringId: 'off1',
    unitId: 'u1',
    hostIds: ['h1'],
    kind: 'final',
    startsAt: iso(START),
    endsAt: iso(START + HOUR),
    locationIds: ['r1'],
    inPerson: true,
    headcount: 40,
    requestedExtraSlots: 0,
    requiredSlots: 2,
    creditMinutes: 90,
    shortNotice: false,
    status: 'locked',
    lockAt: iso(START - 7 * 24 * HOUR),
    lockedAt: iso(START - 7 * 24 * HOUR),
    alertsSent: [],
    changingSince: null,
    cancelling: false,
    cancelReason: null,
    version: 3,
    ...stamp,
    updatedBy: 'system',
  });
  for (const n of [1, 2]) {
    db.seed(`${EVENT_PATH}/slots/s${n}`, slot(n));
    const none = { assigneeId: null, hostIds: ['h1'], claimedAt: null };
    db.seed(`${EVENT_PATH}/slots/s${n}/private/assignment`, none);
  }
};

/** An organization with a locked event of two open slots, three workers, a host and an admin. */
export function seedWorld(db: MemoryFirestore): void {
  policies(db);
  offering(db);
  lockedEvent(db);
  person(db, 'h1', ['host']);
  person(db, 'a1', ['unit_admin']);
  for (const w of ['w1', 'w2', 'w3']) {
    person(db, w, ['worker']);
    db.seed(`orgs/${ORG}/people/${w}/booking/t1`, booking());
  }
  const token = 'device-token-w1-000000000';
  db.seed(`orgs/${ORG}/people/w1/devices/d1`, { token, expiresAt: '2099-01-01T00:00:00.000Z' });
  // w2 is busy at that time: Rules refuses, so w2 is not told.
  const busy = [{ kind: 'once', startsAt: START - HOUR, endsAt: START + 2 * HOUR }];
  db.seed(`orgs/${ORG}/people/w2/booking/t1`, booking({ busyIntervals: busy }));
}
