import type {
  CheckContext,
  CheckPage,
  CheckPort,
  HealthDeps,
  HealthRuntime,
  HealthScope,
  HealthTx,
} from './ports';
import type { CheckId, Finding } from './types';

type Doc = Record<string, unknown>;

/** An in-memory store as strict as the platform adapter: buffered writes, create-only, one write per path. */
export class MemoryStore {
  readonly docs = new Map<string, Doc>();
  failAfterTransactions: number | undefined;
  private count = 0;
  private seq = 0;
  nowMs = Date.parse('2027-02-02T10:00:00.000Z');

  readonly newId = (): string => `id${++this.seq}`;
  readonly now = (): Date => new Date(this.nowMs);

  put(path: string, data: Doc): void {
    this.docs.set(path, structuredClone(data));
  }

  at(path: string): Doc | undefined {
    return this.docs.get(path);
  }

  list(prefix: string): string[] {
    return [...this.docs.keys()].filter(
      (k) => k.startsWith(`${prefix}/`) && !k.slice(prefix.length + 1).includes('/'),
    );
  }

  private tx(writes: Map<string, { data: Doc; create: boolean }>): HealthTx {
    const docs = this.docs;
    return {
      get: <T>(path: string) => Promise.resolve(structuredClone(docs.get(path)) as T | undefined),
      set(path, data) {
        if (writes.has(path)) throw new Error(`second write to ${path}`);
        writes.set(path, { data: structuredClone(data) as Doc, create: false });
      },
      create(path, data) {
        if (writes.has(path)) throw new Error(`second write to ${path}`);
        writes.set(path, { data: structuredClone(data) as Doc, create: true });
      },
      listPage: <T>(
        col: string,
        o: { where?: { field: string; equals: string }; afterId?: string; limit: number },
      ) => {
        const ids = this.list(col)
          .map((p) => p.slice(col.length + 1))
          .filter((id) => o.afterId === undefined || id > o.afterId)
          .filter(
            (id) =>
              o.where === undefined || docs.get(`${col}/${id}`)?.[o.where.field] === o.where.equals,
          )
          .sort()
          .slice(0, o.limit);
        return Promise.resolve(
          ids.map((id) => ({ id, data: structuredClone(docs.get(`${col}/${id}`)) as T })),
        );
      },
    };
  }

  readonly runtime: HealthRuntime = {
    transact: async <T>(fn: (s: HealthScope) => Promise<T>): Promise<T> => {
      this.count += 1;
      if (this.failAfterTransactions !== undefined && this.count > this.failAfterTransactions)
        throw new Error('simulated crash');
      const writes = new Map<string, { data: Doc; create: boolean }>();
      const out = await fn({ tx: this.tx(writes), now: this.now, newId: this.newId });
      for (const [path, w] of writes)
        if (w.create && this.docs.has(path)) throw new Error(`create over existing ${path}`);
      for (const [path, w] of writes) this.docs.set(path, w.data);
      return out;
    },
  };

  resetCount(): void {
    this.count = 0;
    this.failAfterTransactions = undefined;
  }
}

export type Logged = [string, Record<string, string | number>];

export interface Setup {
  readonly store: MemoryStore;
  readonly logs: Logged[];
  deps(checks: readonly CheckPort[], extra?: Partial<HealthDeps>): HealthDeps;
}

export const ORG = 'o1';
export const UNIT = `orgs/${ORG}/units/u1`;

export function setup(
  zone = 'America/Los_Angeles',
  kind: 'trial' | 'standard' = 'standard',
): Setup {
  const store = new MemoryStore();
  const logs: Logged[] = [];
  store.put(`orgs/${ORG}`, { status: 'active', kind });
  store.put(`orgs/${ORG}/public/profile`, { timezone: zone });
  store.put(UNIT, { name: 'Unit' });
  return {
    store,
    logs,
    deps: (checks, extra = {}) => ({
      runtime: store.runtime,
      orgs: { page: () => Promise.resolve({ ids: [ORG] }) },
      checks,
      log: (m, d) => void logs.push([m, d]),
      holdsReadable: () => Promise.resolve(true),
      now: store.now,
      ...extra,
    }),
  };
}

export const page = (over: Partial<CheckPage> = {}): CheckPage => ({
  checked: 0,
  skippedHeld: 0,
  needs: [],
  failed: 0,
  ...over,
});

export const port = (id: CheckId, run: (ctx: CheckContext) => Promise<CheckPage>): CheckPort => ({
  id,
  run,
});

export const finding = (over: Partial<Finding> = {}): Finding => ({
  checkId: 'H-13',
  targetPath: `${UNIT}/events/e1`,
  audience: 'coordinator',
  unitPath: UNIT,
  subjectIds: ['p1'],
  category: 'attendance',
  labels: { course: 'CS 160' },
  ...over,
});
