import type { AuditTx } from '../audit';
import type { Ctx, IdentityDeps, MembershipDoc } from '../identity';
import { identityPort } from './identity-port';
import type {
  FacultyDirectory,
  FileStore,
  IdentityPort,
  ImportDeps,
  ImportRuntime,
  ImportScope,
  ImportTx,
} from './ports';

const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;
const ODD_SLASHES = /^\/|\/$|\/\//;
const clone = <T>(v: T): T => structuredClone(v);

/** One transaction: reads are recorded, writes buffered, and commit aborts on a stale read. */
export class FakeTx implements ImportTx, AuditTx {
  private readonly seen = new Map<string, number>();
  private readonly sets = new Map<string, object>();
  private readonly deletes = new Set<string>();
  private readonly creates = new Map<string, object>();
  readonly afterCommit: (() => Promise<void>)[] = [];

  constructor(private readonly db: FakeDb) {}

  private touch(path: string): void {
    if (!this.seen.has(path)) this.seen.set(path, this.db.version(path));
  }

  get<T>(path: string): Promise<T | undefined> {
    this.touch(path);
    const found = this.db.docs.get(path);
    return Promise.resolve(found === undefined ? undefined : (clone(found) as T));
  }

  private guard(path: string): void {
    if (ODD_SLASHES.test(path)) throw new Error('INVALID_PATH');
    if (this.sets.has(path) || this.deletes.has(path) || this.creates.has(path))
      throw new Error(`DOUBLE_WRITE: ${path}`);
  }

  set(path: string, data: object): void {
    if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
    this.guard(path);
    this.sets.set(path, clone(data));
  }

  delete(path: string): void {
    if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
    this.guard(path);
    this.deletes.add(path);
  }

  create(path: string, data: object): void {
    this.guard(path);
    this.creates.set(path, clone(data));
  }

  list<T>(collectionPath: string, limit: number): Promise<{ id: string; data: T }[]> {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('INVALID_LIMIT');
    const depth = collectionPath.split('/').length + 1;
    const out: { id: string; data: T }[] = [];
    for (const [path, data] of [...this.db.docs].sort(([a], [b]) => a.localeCompare(b))) {
      const parts = path.split('/');
      if (!path.startsWith(`${collectionPath}/`) || parts.length !== depth) continue;
      if (out.length >= limit) break;
      this.touch(path);
      out.push({ id: parts[parts.length - 1] as string, data: clone(data) as T });
    }
    return Promise.resolve(out);
  }

  findOne<T>(collectionPath: string, field: string, value: string) {
    const depth = collectionPath.split('/').length + 1;
    for (const [path, data] of this.db.docs) {
      const parts = path.split('/');
      const inside = path.startsWith(`${collectionPath}/`) && parts.length === depth;
      if (inside && (data as Record<string, unknown>)[field] === value)
        return Promise.resolve({ id: parts[parts.length - 1] as string, data: clone(data) as T });
    }
    return Promise.resolve(undefined);
  }

  listMemberships(orgId: string, pid: string) {
    const out: { unitId: string; data: MembershipDoc }[] = [];
    for (const [path, data] of this.db.docs) {
      const m = new RegExp(`^orgs/${orgId}/units/([^/]+)/memberships/${pid}$`).exec(path);
      const d = data as MembershipDoc;
      if (m && d.orgId === orgId && d.personId === pid)
        out.push({ unitId: m[1] as string, data: clone(d) });
    }
    return Promise.resolve(out);
  }

  /** Applies the writes; a document read earlier and changed since aborts the whole commit. */
  commit(): void {
    for (const [path, v] of this.seen) if (this.db.version(path) !== v) throw new Error('ABORTED');
    for (const path of this.creates.keys())
      if (this.db.docs.has(path)) throw new Error('ALREADY_EXISTS');
    for (const [p, d] of [...this.sets, ...this.creates]) this.db.put(p, d);
    for (const p of this.deletes) this.db.remove(p);
  }
}

export class FakeDb {
  readonly docs = new Map<string, object>();
  private readonly versions = new Map<string, number>();
  now = new Date('2027-01-10T12:00:00.000Z');
  private counter = 0;
  readonly commits: number[] = [];

  version(path: string): number {
    return this.versions.get(path) ?? 0;
  }
  put(path: string, data: object): void {
    this.docs.set(path, data);
    this.versions.set(path, this.version(path) + 1);
  }
  remove(path: string): void {
    this.docs.delete(path);
    this.versions.set(path, this.version(path) + 1);
  }
  seed(path: string, data: object): void {
    this.put(path, clone(data));
  }
  at<T = Record<string, unknown>>(path: string): T | undefined {
    return this.docs.get(path) as T | undefined;
  }
  under(prefix: string): string[] {
    return [...this.docs.keys()].filter((p) => p.startsWith(prefix)).sort();
  }
  newId = (): string => `n${(++this.counter).toString(16).padStart(8, '0')}`;
}

export class FakeFiles implements FileStore {
  readonly files = new Map<string, Uint8Array>();
  readonly removed: string[] = [];
  failRemove = false;
  onRemove: (() => void) | undefined;
  read(ref: string): Promise<Uint8Array> {
    const f = this.files.get(ref);
    return f === undefined ? Promise.reject(new Error('NO_FILE')) : Promise.resolve(f);
  }
  remove(ref: string): Promise<void> {
    if (this.failRemove) return Promise.reject(new Error('STORAGE_DOWN'));
    this.files.delete(ref);
    this.removed.push(ref);
    this.onRemove?.();
    return Promise.resolve();
  }
}

export class FakeDirectory implements FacultyDirectory {
  readonly map = new Map<string, string>();
  readonly asked: string[][] = [];
  emailsFor(_orgId: string, ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    this.asked.push([...ids]);
    return Promise.resolve(this.map);
  }
}

/** Stands in for the Identity function that does not exist yet; writes only the default field. */
export const fakeIdentity: IdentityPort = {
  ...identityPort,
  setGradingDefault: async (_ctx, unitPath, pid, minutes, deps) => {
    const path = `${unitPath}/memberships/${pid}`;
    const current = await deps.tx.get<MembershipDoc & { defaultGradingMinutesPerWeek?: number }>(
      path,
    );
    if (current === undefined) throw new Error('NO_MEMBERSHIP');
    const before = current.defaultGradingMinutesPerWeek ?? null;
    if (before === minutes) return { value: { before, changed: false }, audit: [], events: [] };
    deps.tx.set(path, { ...current, defaultGradingMinutesPerWeek: minutes });
    return { value: { before, changed: true }, audit: [], events: [] };
  },
};

export interface World {
  readonly db: FakeDb;
  readonly files: FakeFiles;
  readonly directory: FakeDirectory;
  readonly deps: ImportDeps;
  readonly revoked: string[];
  readonly admin: Ctx;
}

export const ORG = 'o1';
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const adminCtx: Ctx = {
  orgId: ORG,
  pid: 'admin1',
  oa: false,
  units: { [UNIT]: ['unit_admin'] },
};

function runtime(db: FakeDb, revoked: string[]): ImportRuntime {
  return {
    async transact<T>(fn: (s: ImportScope) => Promise<T>): Promise<T> {
      const tx = new FakeTx(db);
      const auth = {
        verifyIdToken: () => Promise.reject(new Error('unused')),
        revokeRefreshTokens: (uid: string) => {
          revoked.push(uid);
          return Promise.resolve();
        },
      };
      const identity: IdentityDeps = {
        tx,
        auth,
        afterCommit: (f) => void tx.afterCommit.push(f),
        now: () => db.now,
        newId: db.newId,
      };
      const result = await fn({ tx, auditTx: tx, identity, now: () => db.now, newId: db.newId });
      tx.commit();
      for (const f of tx.afterCommit) await f();
      db.commits.push(db.commits.length);
      return result;
    },
  };
}

/** A unit with an active organization, its agreement recorded and one allowed email domain. */
export function makeWorld(options: { agreement?: boolean; domains?: unknown } = {}): World {
  const db = new FakeDb();
  const files = new FakeFiles();
  const directory = new FakeDirectory();
  const revoked: string[] = [];
  db.seed(`orgs/${ORG}`, {
    slug: 'test',
    ...(options.agreement === false ? {} : { agreementSignedAt: new Date('2026-12-01T00:00:00Z') }),
    allowedEmailDomains: options.domains ?? ['campus.test'],
  });
  db.seed(UNIT_PATH, { name: 'Unit', status: 'active' });
  db.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  const deps: ImportDeps = {
    runtime: runtime(db, revoked),
    files,
    directory,
    identity: fakeIdentity,
  };
  return { db, files, directory, deps, revoked, admin: adminCtx };
}
