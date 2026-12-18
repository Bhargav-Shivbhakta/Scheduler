import type { BookingRuntime, TxScope } from '../booking';
import type { Ctx } from '../identity';
import type { AttendanceDeps, CodeKey, CodeKeys } from './ports';
import { ContentionError, FakeStore } from './testing.store.fakes';

export { ContentionError, FakeStore };

export const START = Date.UTC(2027, 2, 10, 18, 0);
export const END = START + 3_600_000;
export const ORG = 'o1';
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const EVENT_PATH = `${UNIT_PATH}/events/e1`;
export const slotPath = (n: number): string => `${EVENT_PATH}/slots/s${n}`;
export const checkinOf = (pid: string, e = 'e1'): string => `${UNIT_PATH}/checkins/${e}_${pid}`;
export const bookingOf = (pid: string): string => `orgs/${ORG}/people/${pid}/booking/t1`;
export const iso = (ms: number): string => new Date(ms).toISOString();
export const MIN = 60_000;

/** A fixed fake key; the real one comes from Secret Manager. */
export const KEY_A: CodeKey = { id: 'k1', secret: new Uint8Array(32).fill(7) };
export const KEY_B: CodeKey = { id: 'k2', secret: new Uint8Array(32).fill(9) };

export const ctxOf = (
  pid: string,
  role: 'worker' | 'host' | 'unit_admin' = 'worker',
  org = ORG,
  unit = UNIT,
): Ctx => ({ orgId: org, pid, oa: false, units: { [unit]: [role] } });

const bookedSlot = (n: number) => ({
  slotPath: slotPath(n),
  unitId: UNIT,
  eventId: 'e1',
  startsAt: START,
  endsAt: END,
  minutes: 60,
  bufferMinutes: 15,
  eventVersion: 3,
});

export const emptyBooking = (assignments: unknown[] = []) => ({
  assignments,
  busyIntervals: [],
  pending: [],
  enrolledOfferingIds: [],
  pendingSurveyCount: 0,
  activeHold: null,
  holdsDayKey: null,
  holdsToday: 0,
  version: 1,
  updatedAt: iso(START - 86_400_000),
  updatedBy: 'import',
});

export const WEEK = '2027-W10';
export const ledgerOf = (pid: string, week = WEEK): string =>
  `orgs/${ORG}/people/${pid}/ledgers/${week}`;
/** When check-in closes for an unextended event: 10 minutes after the start. */
export const CLOSES = START + 10 * MIN;

/** One assigned slot of the event, its window closing 10 minutes after the start. */
const slotDoc = () => ({
  state: 'assigned',
  unitId: UNIT,
  eventId: 'e1',
  offeringId: 'off1',
  startsAt: iso(START),
  endsAt: iso(END),
  locationIds: ['r1'],
  held: false,
  creditMinutes: 60,
  closeOutBlocked: false,
  checkInClosesAt: iso(CLOSES),
  version: 2,
  createdAt: iso(START - 86_400_000),
  updatedAt: iso(START - 86_400_000),
  updatedBy: 'system',
});

/** One locked event with host h1, check-in from 15 minutes before to 10 after the start, workers holding s1..sN. */
export function seedWorld(store: FakeStore, workers: string[]): void {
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
  store.seed(EVENT_PATH, {
    offeringId: 'off1',
    unitId: UNIT,
    hostIds: ['h1'],
    startsAt: iso(START),
    endsAt: iso(END),
    status: 'locked',
    version: 3,
  });
  workers.forEach((w, i) => {
    const n = i + 1;
    store.seed(slotPath(n), slotDoc());
    store.seed(`${slotPath(n)}/private/assignment`, {
      assigneeId: w,
      hostIds: ['h1'],
      claimedAt: iso(START - 86_400_000),
    });
    store.seed(bookingOf(w), emptyBooking([bookedSlot(n)]));
    seedHours(store, w, n);
  });
}

export const windowPath = `${UNIT_PATH}/checkinWindows/e1`;

export interface World {
  readonly store: FakeStore;
  readonly runtime: BookingRuntime;
  readonly deps: AttendanceDeps;
  clock: number;
  keys: CodeKeys;
  readonly sleeps: number[];
  /** Runs once inside the next transaction attempt, after its reads and before its commit. */
  interfere: (() => void) | null;
  /** Ordinals of `transact` calls (1-based) whose commit fails with contention. */
  readonly contend: Set<number>;
  attempts: number;
  /** The random jitter the runtime returns. */
  jitter: number;
}

export function makeWorld(workers: string[] = ['w1', 'w2'], at = START - 5 * MIN): World {
  const store = new FakeStore();
  seedWorld(store, workers);
  let n = 0;
  const world = {
    store,
    clock: at,
    keys: { current: KEY_A } as CodeKeys,
    sleeps: [] as number[],
    interfere: null as (() => void) | null,
    contend: new Set<number>(),
    attempts: 0,
    jitter: 0.5,
  } as World;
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
      hook?.();
      if (world.contend.has(world.attempts)) throw new ContentionError();
      commit();
      return result;
    },
    snapshot: (fn) => fn(store.reader(() => new Date(world.clock))),
    isContention: (e) => e instanceof ContentionError,
    sleep: (ms) => Promise.resolve(void world.sleeps.push(ms)),
    random: () => world.jitter,
  };
  const deps: AttendanceDeps = { runtime, keys: { load: () => Promise.resolve(world.keys) } };
  return Object.assign(world, { runtime, deps });
}

export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

export * from './testing.extras.fakes';
import { seedHours, seedPolicies } from './testing.extras.fakes';

/** A worker window that is open for every test date (T2-014: a worker membership needs one). */
export const OPEN_ACCESS = {
  startsAt: '2020-01-01T00:00:00.000Z',
  endsAt: '2099-01-01T00:00:00.000Z',
  kind: 'term',
  termIds: [],
  setBy: 'import',
  noticeSentFor: null,
} as const;
