import type { IdentityDeps, VerifiedToken } from '@scheduler/engine-identity';
import type { Runtime } from './identity-handlers';

const clone = <T>(v: T): T => structuredClone(v);
const AT = '2026-01-05T10:00:00.000Z';

/** In-memory Runtime for handler tests: one transaction applies its writes only if it succeeds. */
export class MemoryRuntime implements Runtime {
  readonly docs = new Map<string, object>();
  readonly tokens = new Map<string, VerifiedToken>();
  readonly revokedUids = new Set<string>();
  private n = 0;

  put(path: string, data: object): void {
    this.docs.set(path, clone(data));
  }

  private authPort(): IdentityDeps['auth'] {
    return {
      verifyIdToken: (token, check) => {
        const t = this.tokens.get(token);
        const bad = !t || (check && this.revokedUids.has(t.uid));
        return bad ? Promise.reject(new Error('rejected')) : Promise.resolve(t);
      },
      revokeRefreshTokens: (uid) => Promise.resolve(void this.revokedUids.add(uid)),
    };
  }

  transact<T>(fn: (deps: IdentityDeps) => Promise<T>): Promise<T> {
    const pending: [string, object][] = [];
    const docs = this.docs;
    const deps: IdentityDeps = {
      tx: {
        get: <D>(path: string) =>
          Promise.resolve(docs.has(path) ? (clone(docs.get(path)) as D) : undefined),
        set: (path, data) => void pending.push([path, clone(data)]),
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
        listMemberships: (org, pid) => {
          const re = new RegExp(`^orgs/${org}/units/([^/]+)/memberships/${pid}$`);
          const out = [...docs].flatMap(([p, d]) => {
            const m = re.exec(p);
            return m ? [{ unitId: m[1] as string, data: clone(d) as never }] : [];
          });
          return Promise.resolve(out);
        },
      },
      auth: this.authPort(),
      now: () => new Date(AT),
      newId: () => `n${String(++this.n).padStart(3, '0')}`,
    };
    return fn(deps).then((result) => {
      for (const [p, d] of pending) docs.set(p, d);
      return result;
    });
  }
}

/** Generated test data: two organizations; an org admin in each; a worker and a unit admin in A. */
export function seedRuntime(rt: MemoryRuntime): void {
  const stamp = { createdAt: AT, updatedAt: AT, updatedBy: 'seed' };
  const person = (org: string, pid: string, email: string, orgAdmin: boolean) =>
    rt.put(`orgs/${org}/people/${pid}`, {
      emailLower: email,
      displayName: pid,
      samlSubject: null,
      authUid: null,
      status: 'active',
      orgAdmin,
      tokensValidAfter: '2026-01-01T00:00:00.000Z',
      ...stamp,
    });
  rt.put('orgs/orgA', { slug: 'a', ssoTenantId: 'tenant-a', status: 'active' });
  rt.put('orgs/orgB', { slug: 'b', ssoTenantId: 'tenant-b', status: 'active' });
  rt.put('orgs/orgA/units/u1', { name: 'U1', status: 'active', ...stamp });
  rt.put('orgs/orgB/units/u1', { name: 'B1', status: 'active', ...stamp });
  person('orgA', 'adminA', 'admin@a.test', true);
  person('orgA', 'workerA', 'worker@a.test', false);
  person('orgB', 'adminB', 'admin@b.test', true);
  rt.put('orgs/orgA/units/u1/memberships/workerA', { roles: ['worker'], active: true, ...stamp });
  for (const [token, org, pid] of [
    ['tA', 'orgA', 'adminA'],
    ['tW', 'orgA', 'workerA'],
    ['tB', 'orgB', 'adminB'],
  ] as const) {
    rt.tokens.set(token, { uid: `uid-${pid}`, authTime: 1_800_000_000, orgId: org, pid });
  }
}
