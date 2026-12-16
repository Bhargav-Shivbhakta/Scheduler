import type { Ctx } from '../identity';
import type { HoursDeps, HoursListDeps, HoursListTx, WorkDeps } from './ports';
import type { AuditTx } from '../audit';

/** Wed 2027-03-10 18:00 UTC = 10:00 PST, in ISO week 2027-W10 (Mon 8 to Sun 14 March). */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const DAY = 86_400_000;
export const NOW = START - 10 * DAY;
export const ORG = 'orgA';
export const PID = 'pw1';
export const PERSON = `orgs/${ORG}/people/${PID}`;
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const WEEK = '2027-W10';
export const slotOf = (n: number, unit = UNIT): string =>
  `orgs/${ORG}/units/${unit}/events/e1/slots/s${n}`;
export const ledgerAt = (pid = PID, week = WEEK): string =>
  `orgs/${ORG}/people/${pid}/ledgers/${week}`;

const ODD_SLASHES = /^\/|\/$|\/\//;
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;

/**
 * In-memory documents with the real adapter's rules: reads see committed data only, writes are
 * buffered until commit, `set` refuses odd paths and the audit-only collections, and a `create`
 * of an existing document fails the commit. Every transaction gets a NEW tx object.
 */
export class FakeStore {
  readonly docs = new Map<string, object>();
  readonly readPaths: string[] = [];
  private writes: (() => void)[] = [];
  private creates: [string, object][] = [];

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
  }

  /**
   * Stores a membership as the Identity engine writes it, with `orgId` and `personId` taken from
   * the path (T-32). Plain `seed` stores exactly what it is given, for tests of bad records.
   */
  seedMember(path: string, data: object): void {
    const m = /^orgs\/([^/]+)\/units\/[^/]+\/memberships\/([^/]+)$/.exec(path);
    this.seed(path, { orgId: m?.[1], personId: m?.[2], ...data });
  }

  at<T = Record<string, unknown>>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }

  paths(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix));
  }

  newTx(): HoursListTx & AuditTx {
    return {
      get: <T>(path: string) => {
        this.readPaths.push(path);
        const d = this.docs.get(path);
        return Promise.resolve(d === undefined ? undefined : (structuredClone(d) as T));
      },
      set: (path, data) => {
        if (ODD_SLASHES.test(path)) throw new Error('INVALID_PATH');
        if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
        const copy = structuredClone(data);
        this.writes.push(() => void this.docs.set(path, copy));
      },
      // Like the adapter: a collection-group query on `memberships` where orgId and personId
      // match, never a listing of unit documents. Only matching documents are read.
      listMemberships: (orgId, pid) => {
        const found = [...this.docs.entries()].filter(([p, d]) => {
          const m = d as { orgId?: unknown; personId?: unknown };
          const parts = p.split('/');
          const here = parts.length === 6 && parts[1] === orgId && parts[4] === 'memberships';
          return here && parts[5] === pid && m.orgId === orgId && m.personId === pid;
        });
        for (const [p] of found) this.readPaths.push(p);
        return Promise.resolve(
          found.map(([p, d]) => ({ unitId: p.split('/')[3] as string, data: structuredClone(d) })),
        );
      },
      list: <T>(col: string, limit: number) => {
        this.readPaths.push(col);
        return Promise.resolve(
          [...this.docs.entries()]
            .filter(([p]) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'))
            .slice(0, limit)
            .map(([p, d]) => ({ id: p.slice(col.length + 1), data: structuredClone(d) as T })),
        );
      },
      create: (path, data) => {
        this.creates.push([path, structuredClone(data)]);
      },
    };
  }

  commit(): void {
    if (this.creates.some(([p]) => this.docs.has(p))) {
      this.rollback();
      throw new Error('ALREADY_EXISTS');
    }
    for (const w of this.writes) w();
    for (const [p, d] of this.creates) this.docs.set(p, d);
    this.rollback();
  }

  rollback(): void {
    this.writes = [];
    this.creates = [];
  }
}

export interface World {
  readonly store: FakeStore;
  clock: number;
  /** Runs one transaction with a fresh tx; commits on success, discards writes on failure. */
  run<T>(
    fn: (tx: HoursListTx, deps: HoursListDeps & HoursDeps & WorkDeps) => Promise<T>,
  ): Promise<T>;
}

/** Org A: time zone, hour policy, one unit admin, one worker with defaults in two units. */
function seedOrg(store: FakeStore): void {
  store.seed(`orgs/${ORG}`, { slug: 'a', status: 'active' });
  store.seed(`orgs/${ORG}/public/profile`, { name: 'Org A', timezone: 'America/Los_Angeles' });
  store.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
    retention: { hours: 365 },
  });
  const worker = (min: number) => ({
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: min,
  });
  store.seedMember(`${UNIT_PATH}/memberships/${PID}`, worker(600));
  store.seedMember(`orgs/${ORG}/units/u2/memberships/${PID}`, worker(300));
  store.seedMember(`${UNIT_PATH}/memberships/pa1`, { roles: ['unit_admin'], active: true });
}

export function makeWorld(): World {
  const store = new FakeStore();
  let n = 0;
  const world: World = {
    store,
    clock: NOW,
    async run(fn) {
      const tx = store.newTx();
      const deps = {
        tx,
        auditTx: tx,
        actorId: 'pa1',
        now: () => new Date(world.clock),
        newId: () => `id${String(++n).padStart(3, '0')}`,
      };
      try {
        const result = await fn(tx, deps);
        store.commit();
        return result;
      } catch (error) {
        store.rollback();
        throw error;
      }
    },
  };
  seedOrg(store);
  return world;
}

const ctxOf = (pid: string, units: Ctx['units'], orgId = ORG): Ctx => ({
  orgId,
  pid,
  oa: false,
  units,
});
export const admin: Ctx = ctxOf('pa1', { [UNIT]: ['unit_admin'] });
export const worker: Ctx = ctxOf(PID, { [UNIT]: ['worker'], u2: ['worker'] });
export const otherUnitAdmin: Ctx = ctxOf('pa2', { u2: ['unit_admin'] });
export const foreignAdmin: Ctx = ctxOf('pa9', { [UNIT]: ['unit_admin'] }, 'orgB');
export const noMfaAdmin: Ctx = { ...ctxOf('pa1', {}), mfaRequired: true };

/** The error code of a rejected promise, or `OK`. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

export const ledgerDoc = (over: Record<string, unknown> = {}) => ({
  allocatedByUnit: {},
  workMinutes: 0,
  entries: [],
  version: 1,
  ...over,
});
