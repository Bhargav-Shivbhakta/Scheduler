import type { Ctx } from '../identity';
import type { BookingRuntime, TxScope } from './ports';
import { ContentionError, FakeStore } from './testing.store.fakes';

export { ContentionError, FakeStore };
export { codeOf, domainEventId, errorOf, trailDocs } from './testing.helpers.fakes';

/** Wed 2027-03-10 18:00 UTC = 10:00 PST, ISO week 2027-W10. The event runs one hour. */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const END = START + 3_600_000;
export const DAY = 86_400_000;
/** Three days before the event: it locked four days ago, so it is locked and open to claims. */
export const NOW = START - 3 * DAY;
export const ORG = 'o1';
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const EVENT_PATH = `${UNIT_PATH}/events/e1`;
export const slotPath = (n: number, event = 'e1'): string =>
  `${UNIT_PATH}/events/${event}/slots/s${n}`;
export const assignmentOf = (n: number): string => `${slotPath(n)}/private/assignment`;
export const personOf = (pid: string): string => `orgs/${ORG}/people/${pid}`;
export const bookingOf = (pid: string, term = 't1'): string => `${personOf(pid)}/booking/${term}`;
export const ledgerOf = (pid: string, week = '2027-W10'): string =>
  `${personOf(pid)}/ledgers/${week}`;
export const iso = (ms: number): string => new Date(ms).toISOString();

export const ctxOf = (
  pid: string,
  role: 'worker' | 'host' | 'unit_admin' = 'worker',
  org = ORG,
): Ctx => ({
  orgId: org,
  pid,
  oa: false,
  units: { [UNIT]: [role] },
});

export const emptyBooking = (over: Record<string, unknown> = {}) => ({
  assignments: [],
  busyIntervals: [],
  enrolledOfferingIds: [],
  pendingSurveyCount: 0,
  activeHold: null,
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
  holdUntil: null,
  creditMinutes: 90,
  version: 1,
  createdAt: iso(NOW - 10 * DAY),
  updatedAt: iso(NOW - 4 * DAY),
  updatedBy: 'system',
  ...over,
});

/** One organization, one unit, an offering, a locked event with `slots` open slots and workers. */
export function seedWorld(store: FakeStore, workers: string[], slots = 2): void {
  store.seed(`orgs/${ORG}`, { slug: 'a', status: 'active' });
  store.seed(`orgs/${ORG}/public/profile`, { name: 'Org', timezone: 'America/Los_Angeles' });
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
    checkInWindow: 30,
  });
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
  for (const w of workers) {
    store.seedMember(`${UNIT_PATH}/memberships/${w}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 600,
    });
    store.seed(bookingOf(w), emptyBooking());
  }
}

export interface World {
  readonly store: FakeStore;
  readonly runtime: BookingRuntime;
  clock: number;
  readonly sleeps: number[];
  /** Runs once inside the next transaction attempt, after its reads and before its commit. */
  interfere: (() => Promise<void>) | null;
  /** How many attempts `transact` has started. */
  attempts: number;
  /** Makes every commit fail with contention while above zero (counts down). */
  alwaysContend: boolean;
}

export function makeWorld(workers: string[] = ['w1', 'w2'], slots = 2): World {
  const store = new FakeStore();
  seedWorld(store, workers, slots);
  let n = 0;
  const world: World = {
    store,
    clock: NOW,
    sleeps: [],
    interfere: null,
    attempts: 0,
    alwaysContend: false,
    runtime: undefined as never,
  };
  const runtime: BookingRuntime = {
    async transact<T>(fn: (scope: TxScope) => Promise<T>): Promise<T> {
      world.attempts += 1;
      const { tx, commit } = store.begin();
      const scope: TxScope = {
        tx,
        auditTx: tx,
        now: () => new Date(world.clock),
        newId: () => `id${String(++n).padStart(4, '0')}`,
      };
      const result = await fn(scope);
      const hook = world.interfere;
      world.interfere = null;
      if (hook !== null) await hook();
      if (world.alwaysContend) throw new ContentionError();
      commit();
      return result;
    },
    isContention: (e) => e instanceof ContentionError,
    sleep: (ms) => Promise.resolve(void world.sleeps.push(ms)),
    random: () => 0.5,
  };
  return Object.assign(world, { runtime });
}

/** Another locked event of the unit (slots s1..sN open), at `startMs` for `minutes`. */
export function seedEvent(store: FakeStore, id: string, startMs: number, slots = 1, minutes = 60) {
  const times = { startsAt: iso(startMs), endsAt: iso(startMs + minutes * 60_000) };
  const path = `${UNIT_PATH}/events/${id}`;
  store.seed(path, eventDoc({ ...times, requiredSlots: slots }));
  for (let n = 1; n <= slots; n += 1)
    store.seed(slotPath(n, id), slotDoc({ ...times, eventId: id }));
  return path;
}
