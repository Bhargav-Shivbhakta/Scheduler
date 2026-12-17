import type { VerifiedToken } from '@scheduler/engine-identity';
import type { HandlerDeps } from './audit-trail';
import type { Runtime } from './identity-handlers';

const clone = <T>(v: T): T => structuredClone(v);
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;
const AT = '2026-01-05T10:00:00.000Z';

/** In-memory Runtime for handler tests: one transaction applies its writes only if it succeeds. */
export class MemoryRuntime implements Runtime {
  readonly docs = new Map<string, object>();
  readonly tokens = new Map<string, VerifiedToken>();
  readonly revokedUids = new Set<string>();
  private n = 0;

  /** Makes the next generated IDs repeat from the start, as a retried call would see them. */
  resetIds(): void {
    this.n = 0;
  }

  put(path: string, data: object): void {
    this.docs.set(path, clone(data));
  }

  private authPort(): HandlerDeps['auth'] {
    return {
      verifyIdToken: (token, check) => {
        const t = this.tokens.get(token);
        const bad = !t || (check && this.revokedUids.has(t.uid));
        return bad ? Promise.reject(new Error('rejected')) : Promise.resolve(t);
      },
      revokeRefreshTokens: (uid) => Promise.resolve(void this.revokedUids.add(uid)),
    };
  }

  transact<T>(fn: (deps: HandlerDeps) => Promise<T>): Promise<T> {
    const pending: [string, object][] = [];
    const creates: [string, object][] = [];
    const deletes: string[] = [];
    const hooks: (() => Promise<void>)[] = [];
    const docs = this.docs;
    const deps: HandlerDeps = {
      auditTx: {
        get: <D>(path: string) =>
          Promise.resolve(docs.has(path) ? (clone(docs.get(path)) as D) : undefined),
        create: (path, data) => {
          // Like FirestoreDocTx.create: a second create of one path in a transaction throws.
          if (creates.some(([p]) => p === path)) throw new Error('ALREADY_EXISTS');
          creates.push([path, clone(data)]);
        },
      },
      tx: docTx(docs, pending, deletes),
      auth: this.authPort(),
      afterCommit: (fn) => void hooks.push(fn),
      now: () => new Date(AT),
      newId: () => `n${String(++this.n).padStart(3, '0')}`,
      ownerPepper: 'fake-owner-pepper',
    };
    return fn(deps).then(async (result) => {
      // Like the store: a create of an existing document fails the whole transaction.
      if (creates.some(([p]) => docs.has(p))) throw new Error('ALREADY_EXISTS');
      for (const [p, d] of pending) docs.set(p, d);
      for (const [p, d] of creates) docs.set(p, d);
      for (const p of deletes) docs.delete(p);
      await Promise.allSettled(hooks.map((h) => h()));
      return result;
    });
  }
}

/** The identity engine's DocTx over the in-memory documents; `set` buffers into `pending`. */
function docTx(
  docs: Map<string, object>,
  pending: [string, object][],
  deletes: string[],
): HandlerDeps['tx'] {
  return {
    delete: (path) => void deletes.push(path),
    get: <D>(path: string) =>
      Promise.resolve(docs.has(path) ? (clone(docs.get(path)) as D) : undefined),
    set: (path, data) => {
      // Like FirestoreDocTx.set: the audit collections are written only through `create`.
      if (AUDIT_ONLY.test(path)) throw new Error('PERMISSION_DENIED');
      pending.push([path, clone(data)]);
    },
    findOne: <D>(col: string, field: string, value: string) => {
      const depth = col.split('/').length + 1;
      for (const [p, d] of docs) {
        const parts = p.split('/');
        const hit = p.startsWith(`${col}/`) && parts.length === depth;
        if (hit && (d as Record<string, unknown>)[field] === value)
          return Promise.resolve({ id: parts.at(-1) as string, data: clone(d) as D });
      }
      return Promise.resolve(undefined);
    },
    // Like the platform adapter (T-32): a membership is found by its orgId and personId fields,
    // and counted only when its path agrees with them.
    listMemberships: (org, pid) => {
      const out = [...docs].flatMap(([p, d]) => {
        const parts = p.split('/');
        const f = d as { orgId?: unknown; personId?: unknown };
        const here =
          parts.length === 6 && parts[1] === org && parts[4] === 'memberships' && parts[5] === pid;
        const ok = here && f.orgId === org && f.personId === pid;
        return ok ? [{ unitId: parts[3] as string, data: clone(d) as never }] : [];
      });
      return Promise.resolve(out);
    },
  };
}

const AUTH_TIME = Date.parse(AT) / 1000 - 60;
const stamp = { createdAt: AT, updatedAt: AT, updatedBy: 'seed' };

function orgDoc(tenant: string, provider: string) {
  return {
    slug: tenant,
    ssoTenantId: tenant,
    ssoProviderId: provider,
    ssoSubjectAttribute: 'eduPersonPrincipalName',
    status: 'active',
    agreementSignedAt: new Date('2026-01-02T00:00:00Z'),
    hecvatRef: 'HECVAT-TEST-1',
  };
}

function seedPerson(rt: MemoryRuntime, o: string, pid: string, email: string, orgAdmin: boolean) {
  rt.put(`orgs/${o}/people/${pid}`, {
    emailLower: email,
    displayName: pid,
    samlSubject: null,
    authUid: `uid-${pid}`,
    status: 'active',
    orgAdmin,
    tokensValidAfter: new Date('2026-01-01T00:00:00Z'),
    lastActiveAt: new Date(Date.parse(AT) - 60_000),
    ...stamp,
  });
  rt.put(`orgs/${o}/emailIndex/${email}`, { pid });
}

function seedTokens(rt: MemoryRuntime): void {
  const rows = [
    ['tA', 'orgA', 'adminA', 'tenant-a'],
    ['tW', 'orgA', 'workerA', 'tenant-a'],
    ['tB', 'orgB', 'adminB', 'tenant-b'],
  ] as const;
  for (const [token, orgId, pid, tenantId] of rows) {
    rt.tokens.set(token, {
      uid: `uid-${pid}`,
      authTime: AUTH_TIME,
      orgId,
      pid,
      tenantId,
      secondFactor: 'totp',
    });
  }
  rt.tokens.set('tAnoMfa', {
    uid: 'uid-adminA',
    authTime: AUTH_TIME,
    orgId: 'orgA',
    pid: 'adminA',
    tenantId: 'tenant-a',
  });
  rt.tokens.set('tOwner', {
    uid: 'owner',
    authTime: AUTH_TIME,
    secondFactor: 'totp',
    platformOwner: true,
  });
}

/** Generated test data: two organizations; an org admin in each; a worker in A; a pending org C. */
export function seedRuntime(rt: MemoryRuntime): void {
  rt.put('orgs/orgA', orgDoc('tenant-a', 'saml.alpha'));
  rt.put('orgs/orgB', orgDoc('tenant-b', 'saml.beta'));
  rt.put('orgs/orgC', { slug: 'c', ssoTenantId: 'tenant-c', status: 'pending' });
  rt.put('orgs/orgA/units/u1', { name: 'U1', status: 'active', ...stamp });
  rt.put('orgs/orgB/units/u1', { name: 'B1', status: 'active', ...stamp });
  seedPerson(rt, 'orgA', 'adminA', 'admin@a.test', true);
  seedPerson(rt, 'orgA', 'workerA', 'worker@a.test', false);
  seedPerson(rt, 'orgB', 'adminB', 'admin@b.test', true);
  rt.put('orgs/orgA/units/u1/memberships/workerA', {
    orgId: 'orgA',
    personId: 'workerA',
    roles: ['worker'],
    workerAccess: {
      startsAt: '2020-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T00:00:00.000Z',
      kind: 'term',
      termIds: [],
      setBy: 'import',
      noticeSentFor: null,
    },
    active: true,
    ...stamp,
  });
  rt.put('system/platformOwners', { uids: ['owner'], testerEmailHmacs: ['not-anyone'] });
  seedTokens(rt);
}
