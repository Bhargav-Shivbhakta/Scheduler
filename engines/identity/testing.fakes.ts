import type { AuthPort, DocTx, IdentityDeps, VerifiedToken } from './ports';
import type { MembershipDoc } from './types';

const clone = <T>(value: T): T => structuredClone(value);

/** In-memory documents with Firestore-like semantics: reads see committed data; writes are buffered. */
export class FakeStore implements DocTx {
  readonly docs = new Map<string, object>();
  private pending: [string, object][] = [];

  seed(path: string, data: object): void {
    this.docs.set(path, clone(data));
  }

  get<T>(path: string): Promise<T | undefined> {
    const found = this.docs.get(path);
    return Promise.resolve(found ? (clone(found) as T) : undefined);
  }

  set(path: string, data: object): void {
    this.pending.push([path, clone(data)]);
  }

  commit(): void {
    for (const [path, data] of this.pending) this.docs.set(path, data);
    this.pending = [];
  }

  rollback(): void {
    this.pending = [];
  }

  findOne<T>(collectionPath: string, field: string, value: string) {
    const depth = collectionPath.split('/').length + 1;
    for (const [path, data] of this.docs) {
      const parts = path.split('/');
      const inside = path.startsWith(`${collectionPath}/`) && parts.length === depth;
      if (inside && (data as Record<string, unknown>)[field] === value) {
        return Promise.resolve({ id: parts[parts.length - 1] as string, data: clone(data) as T });
      }
    }
    return Promise.resolve(undefined);
  }

  listMemberships(orgId: string, pid: string) {
    const out: { unitId: string; data: MembershipDoc }[] = [];
    for (const [path, data] of this.docs) {
      const m = new RegExp(`^orgs/${orgId}/units/([^/]+)/memberships/${pid}$`).exec(path);
      if (m) out.push({ unitId: m[1] as string, data: clone(data) as MembershipDoc });
    }
    return Promise.resolve(out);
  }
}

/** Fake auth provider: tokens are registered by the test; revoked users fail checked verification. */
export class FakeAuth implements AuthPort {
  readonly tokens = new Map<string, VerifiedToken>();
  readonly revokedUids = new Set<string>();
  readonly revokeCalls: string[] = [];

  issue(idToken: string, token: VerifiedToken): void {
    this.tokens.set(idToken, token);
  }

  verifyIdToken(idToken: string, checkRevoked: boolean): Promise<VerifiedToken> {
    const token = this.tokens.get(idToken);
    if (!token) return Promise.reject(new Error('bad token'));
    if (checkRevoked && this.revokedUids.has(token.uid))
      return Promise.reject(new Error('revoked'));
    return Promise.resolve(token);
  }

  revokeRefreshTokens(uid: string): Promise<void> {
    this.revokedUids.add(uid);
    this.revokeCalls.push(uid);
    return Promise.resolve();
  }
}

export interface World {
  readonly store: FakeStore;
  readonly auth: FakeAuth;
  readonly deps: IdentityDeps;
  /** Runs one "transaction": writes are committed only when `fn` resolves. */
  run<T>(fn: (deps: IdentityDeps) => Promise<T>): Promise<T>;
}

export const T0 = '2026-01-05T10:00:00.000Z';

export function makeWorld(): World {
  const store = new FakeStore();
  const auth = new FakeAuth();
  let n = 0;
  const deps: IdentityDeps = {
    tx: store,
    auth,
    now: () => new Date(T0),
    newId: () => `id${String(++n).padStart(3, '0')}`,
  };
  const run = async <T>(fn: (d: IdentityDeps) => Promise<T>): Promise<T> => {
    try {
      const result = await fn(deps);
      store.commit();
      return result;
    } catch (error) {
      store.rollback();
      throw error;
    }
  };
  return { store, auth, deps, run };
}

const stamp = { createdAt: T0, updatedAt: T0, updatedBy: 'seed' };

/** Generated test data: two organizations, two units in the first, a few people. */
export function seedWorld(w: World): void {
  w.store.seed('orgs/orgA', { slug: 'alpha', ssoTenantId: 'tenant-a', status: 'active' });
  w.store.seed('orgs/orgB', { slug: 'beta', ssoTenantId: 'tenant-b', status: 'active' });
  for (const u of ['u1', 'u2']) {
    w.store.seed(`orgs/orgA/units/${u}`, { name: `Unit ${u}`, status: 'active', ...stamp });
  }
  w.store.seed('orgs/orgB/units/u1', { name: 'Other unit', status: 'active', ...stamp });
  person(w, 'orgA', 'padmin', 'oadmin@a.test', { orgAdmin: true });
  person(w, 'orgA', 'pu1', 'u1admin@a.test');
  person(w, 'orgA', 'pw1', 'worker1@a.test');
  person(w, 'orgB', 'pb1', 'admin@b.test', { orgAdmin: true });
  member(w, 'orgA', 'u1', 'pu1', ['unit_admin']);
  member(w, 'orgA', 'u1', 'pw1', ['worker']);
}

export function person(w: World, org: string, pid: string, email: string, extra = {}): void {
  w.store.seed(`orgs/${org}/people/${pid}`, {
    emailLower: email,
    displayName: `Person ${pid}`,
    samlSubject: null,
    authUid: null,
    status: 'active',
    orgAdmin: false,
    tokensValidAfter: '2026-01-01T00:00:00.000Z',
    ...stamp,
    ...extra,
  });
}

export function member(w: World, org: string, unit: string, pid: string, roles: string[]): void {
  w.store.seed(`orgs/${org}/units/${unit}/memberships/${pid}`, { roles, active: true, ...stamp });
}
