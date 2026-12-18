import type { HandlerDeps } from './audit-trail';

const clone = <T>(v: T): T => structuredClone(v);
const AUDIT_ONLY = /^orgs\/[^/]+\/(?:audit|domainEvents|consumerMarks)(?:\/|$)/;

/** The identity engine's DocTx over the in-memory documents; `set` buffers into `pending`. */
export function docTx(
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
