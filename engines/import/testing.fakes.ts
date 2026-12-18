import { pepperCanary, type Ctx, type IdentityDeps } from '../identity';
import { identityPort } from './identity-port';
import type { FileStore, IdentityPort, ImportDeps, ImportRuntime, ImportScope } from './ports';

import { FakeTx } from './fake-tx.fakes';
export { FakeTx };
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const clone = <T>(v: T): T => structuredClone(v);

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
  readonly types = new Map<string, string>();
  failRemove = false;
  onRemove: (() => void) | undefined;
  read(ref: string): Promise<Uint8Array> {
    const f = this.files.get(ref);
    return f === undefined ? Promise.reject(new Error('NO_FILE')) : Promise.resolve(f);
  }
  /** Objects under a temporary hold: `remove` refuses them, as Cloud Storage does. */
  readonly held = new Set<string>();
  readonly created = new Map<string, string>();
  stat(
    ref: string,
  ): Promise<{ size: number; contentType: string; temporaryHold: boolean } | undefined> {
    const f = this.files.get(ref);
    if (f === undefined) return Promise.resolve(undefined);
    const type = this.types.get(ref) ?? (f[0] === 0x50 && f[1] === 0x4b ? XLSX : 'text/csv');
    return Promise.resolve({
      size: f.length,
      contentType: type,
      temporaryHold: this.held.has(ref),
    });
  }
  setHold(ref: string, on: boolean): Promise<void> {
    if (!this.files.has(ref)) return Promise.reject(new Error('NOT_FOUND'));
    if (on) this.held.add(ref);
    else this.held.delete(ref);
    return Promise.resolve();
  }
  list(token: string | null, limit: number) {
    const names = [...this.files.keys()].sort().filter((n) => token === null || n > token);
    const page = names.slice(0, limit);
    return Promise.resolve({
      objects: page.map((ref) => ({
        ref,
        createdAt: this.created.get(ref) ?? '2027-01-10T12:00:00.000Z',
        temporaryHold: this.held.has(ref),
      })),
      next: names.length > limit ? (page[page.length - 1] as string) : null,
    });
  }
  signUpload(
    ref: string,
    limits: { maxBytes: number; contentType: string; expiresInSeconds: number },
  ): Promise<string> {
    return Promise.resolve(
      `https://upload.test/${ref}?max=${limits.maxBytes}&t=${limits.expiresInSeconds}`,
    );
  }
  remove(ref: string): Promise<void> {
    if (this.failRemove) return Promise.reject(new Error('STORAGE_DOWN'));
    if (this.held.has(ref)) return Promise.reject(new Error('OBJECT_HELD'));
    this.files.delete(ref);
    this.removed.push(ref);
    this.onRemove?.();
    return Promise.resolve();
  }
}

/** Test data only: faculty ID → email. The engine never sees this; tests turn it into a hosts file. */
export class FakeDirectory {
  readonly map = new Map<string, string>();
}

/** The real Identity wiring: Import tests run against the real Identity functions. */
export const fakeIdentity: IdentityPort = identityPort;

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
      if (!db.docs.has('system/platformOwners'))
        db.seed('system/platformOwners', {
          testerEmailHmacs: ['not-anyone'],
          pepperCanary: pepperCanary('fake-owner-pepper'),
        });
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
        ownerPepper: 'fake-owner-pepper',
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
  db.seed(`orgs/${ORG}/public/profile`, { timezone: 'America/Los_Angeles' });
  // The unit has set when worker access ends for the test term (P-49 (1)); a test may delete it.
  db.seed(`${UNIT_PATH}/terms/t2027s`, { workerAccessEndsOn: '2027-05-21' });
  db.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  const deps: ImportDeps = {
    runtime: runtime(db, revoked),
    files,
    holds: () => Promise.resolve([]),
    identity: fakeIdentity,
  };
  return { db, files, directory, deps, revoked, admin: adminCtx };
}
