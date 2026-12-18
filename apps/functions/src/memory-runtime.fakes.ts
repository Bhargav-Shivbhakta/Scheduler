import { identityDepsOf } from './identity-deps';
import { withOwnerPepper } from './pepper-bound';
import { pepperCanary, type VerifiedToken } from '@scheduler/engine-identity';
import type { HandlerDeps } from './audit-trail';
import type { Runtime } from './identity-handlers';
import { docTx } from './memory-doc-tx.fakes';

const clone = <T>(v: T): T => structuredClone(v);
const AT = '2026-01-05T10:00:00.000Z';

/** In-memory Runtime for handler tests: one transaction applies its writes only if it succeeds. */
export class MemoryRuntime implements Runtime {
  readonly docs = new Map<string, object>();
  readonly tokens = new Map<string, VerifiedToken>();
  readonly revokedUids = new Set<string>();
  private n = 0;
  /** The environment the wiring reads (`TRIAL_LINK_PEPPER`); as deployed (the pepper is always set); a test may empty it. */
  env: NodeJS.ProcessEnv = { TRIAL_LINK_PEPPER: 'fake-owner-pepper' };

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
      // Built by the same function every real wiring uses, so a fake cannot hide a missing pepper.
      ...identityDepsOf(
        {
          tx: docTx(docs, pending, deletes),
          auth: this.authPort(),
          afterCommit: (f) => void hooks.push(f),
          newId: () => `n${String(++this.n).padStart(3, '0')}`,
          now: () => new Date(AT),
        },
        withOwnerPepper({}).bound,
        this.env,
      ),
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
  rt.put('system/platformOwners', {
    uids: ['owner'],
    testerEmailHmacs: ['not-anyone'],
    pepperCanary: pepperCanary('fake-owner-pepper'),
  });
  seedTokens(rt);
}
