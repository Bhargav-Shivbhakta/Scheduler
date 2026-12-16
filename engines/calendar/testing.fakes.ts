import type { Ctx } from '../identity';
import { DEFAULT_UNIT_POLICY } from '../rules';
import type { BusyBlock } from '../rules';
import type {
  BookingPort,
  CalendarDeps,
  CalendarTx,
  EventCopy,
  EventQueryPort,
  SlotPort,
  SlotTemplate,
} from './ports';
import { FakeStore } from './testing.store.fakes';
export { FakeStore };

/** Wed 2027-03-10 18:00 UTC = 10:00 PST: the class meeting used by the test offering. */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const DAY = 86_400_000;
export const HOUR = 3_600_000;
export const NOW = START - 20 * DAY;
export const ORG = 'orgA';
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const OFFERING = `${UNIT_PATH}/offerings/off1`;
export const isoOf = (ms: number): string => new Date(ms).toISOString();

export class FakeSlots implements SlotPort {
  readonly calls: { method: string; args: unknown[] }[] = [];
  failOn: string | null = null;

  private note(method: string, ...args: unknown[]): Promise<void> {
    this.calls.push({ method, args });
    return this.failOn === method
      ? Promise.reject(new Error('slot port failed'))
      : Promise.resolve();
  }

  createClosedSlots(_tx: CalendarTx, path: string, n: number, view: SlotTemplate) {
    return this.note('createClosedSlots', path, n, view);
  }
  openSlots(_tx: CalendarTx, path: string) {
    return this.note('openSlots', path);
  }
  copyEventToSlots(_tx: CalendarTx, path: string, view: EventCopy) {
    return this.note('copyEventToSlots', path, view);
  }
  named(method: string) {
    return this.calls.filter((c) => c.method === method);
  }
}

export class FakeBookings implements BookingPort {
  readonly replaced: { personPath: string; patterns: readonly BusyBlock[] }[] = [];
  held: readonly string[] = [];
  lastQuery: { block: BusyBlock; zone: string } | null = null;

  replaceOwnBusy(_tx: CalendarTx, personPath: string, patterns: readonly BusyBlock[]) {
    this.replaced.push({ personPath, patterns });
    return Promise.resolve();
  }
  heldSlotsOverlapping(_tx: CalendarTx, _p: string, block: BusyBlock, zone: string) {
    this.lastQuery = { block, zone };
    return Promise.resolve(this.held);
  }
}

export class FakeDue implements EventQueryPort {
  found: readonly { path: string }[] = [];
  dueForLock() {
    return Promise.resolve(this.found);
  }
}

export interface World {
  readonly store: FakeStore;
  readonly slots: FakeSlots;
  readonly bookings: FakeBookings;
  readonly deps: CalendarDeps;
  clock: number;
}

/** Org A with one unit, a policy, a time zone and one offering (50 enrolled, Wednesdays 10:00). */
export function makeWorld(): World {
  const store = new FakeStore();
  const slots = new FakeSlots();
  const bookings = new FakeBookings();
  let n = 0;
  const world: World = {
    store,
    slots,
    bookings,
    clock: NOW,
    deps: {
      tx: store.tx,
      auditTx: store.tx,
      slots,
      bookings,
      now: () => new Date(world.clock),
      newId: () => `id${String(++n).padStart(3, '0')}`,
    },
  };
  store.seed(`orgs/${ORG}/public/profile`, { name: 'Org A', timezone: 'America/Los_Angeles' });
  store.seed(`${UNIT_PATH}/policies/current`, { ...DEFAULT_UNIT_POLICY, checkInWindow: 30 });
  store.seed(OFFERING, {
    hostIds: ['ph1', 'ph2'],
    pattern: [{ isoWeekday: 3, startMinute: 600, endMinute: 675 }],
    locationId: 'room1',
    enrollment: 50,
  });
  return world;
}

const ctxOf = (pid: string, roles: Ctx['units'], oa = false): Ctx => ({
  orgId: ORG,
  pid,
  oa,
  units: roles,
});
export const host: Ctx = ctxOf('ph1', { [UNIT]: ['host'] });
export const otherHost: Ctx = ctxOf('ph9', { [UNIT]: ['host'] });
export const admin: Ctx = ctxOf('pa1', { [UNIT]: ['unit_admin'] });
export const worker: Ctx = ctxOf('pw1', { [UNIT]: ['worker'] });
export const foreignHost: Ctx = { ...host, orgId: 'orgB' };
export const otherUnitHost: Ctx = ctxOf('ph1', { u2: ['host'] });

/** The default valid post: Wednesday class time, one room, no extra slots. */
export const post = (over: Record<string, unknown> = {}) => ({
  offeringPath: OFFERING,
  kind: 'midterm',
  startsAt: isoOf(START),
  endsAt: isoOf(START + 75 * 60_000),
  locationIds: ['room1'],
  inPerson: true,
  extraSlots: 0,
  ...over,
});

/** The error code of a rejected promise, or `OK`. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

/** Runs one transaction: commits the buffered writes on success, discards them on failure. */
export async function run<T>(w: World, fn: () => Promise<T>): Promise<T> {
  try {
    const result = await fn();
    w.store.commit();
    return result;
  } catch (error) {
    w.store.rollback();
    throw error;
  }
}
