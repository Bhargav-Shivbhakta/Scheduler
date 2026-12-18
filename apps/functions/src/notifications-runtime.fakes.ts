import type { NotificationsRuntime } from './notifications-handlers';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';

/** A tiny in-memory transaction: writes apply only when the function succeeds. */
export function memoryRun(docs: Map<string, object>): NotificationsRuntime['run'] {
  return async (fn) => {
    const staged: [string, object | null, 'set' | 'create' | 'delete'][] = [];
    const out = await fn({
      get: <T>(p: string) =>
        Promise.resolve(docs.has(p) ? (structuredClone(docs.get(p)) as T) : undefined),
      set: (p, d) => void staged.push([p, structuredClone(d), 'set']),
      create: (p, d) => void staged.push([p, structuredClone(d), 'create']),
      delete: (p) => void staged.push([p, null, 'delete']),
    });
    // Like the store: a create of an existing document fails the whole transaction.
    if (staged.some(([p, , op]) => op === 'create' && docs.has(p)))
      throw new Error('ALREADY_EXISTS');
    for (const [p, d, op] of staged) {
      if (op === 'delete') docs.delete(p);
      else docs.set(p, d as object);
    }
    return out;
  };
}

const never = (name: string) => () => Promise.reject(new Error(`unexpected call: ${name}`));

const CONFIG = {
  from: 'S <n@s.test>',
  replyTo: 'h@s.test',
  baseUrl: 'https://app.test',
  privacyUrl: 'https://app.test/privacy',
  settingsUrl: 'https://app.test/settings',
};

const FACTS = {
  staffing: never('facts'),
  personal: never('facts'),
  slots: never('facts'),
  stands: never('facts'),
  held: never('facts'),
};

export function makeRuntime(over: Partial<NotificationsRuntime> = {}) {
  const identity = new MemoryRuntime();
  seedRuntime(identity);
  const docs = new Map<string, object>();
  const logs: [string, object][] = [];
  let n = 0;
  const rt: NotificationsRuntime = {
    identity,
    run: memoryRun(docs),
    now: () => new Date('2027-03-01T10:00:00.000Z'),
    newId: () => `id${++n}`,
    log: (m, d) => void logs.push([m, d]),
    config: CONFIG,
    index: { listDue: () => Promise.resolve([]) },
    jobs: { listOpen: () => Promise.resolve([]) },
    devices: { listExpired: () => Promise.resolve([]) },
    retention: { listExpired: () => Promise.resolve([]) },
    holds: { holdsOf: () => Promise.resolve([]) },
    recipients: { resolve: never('recipients') },
    facts: FACTS,
    audience: { eligibleWorkers: never('audience'), activeWorkers: never('audience') },
    directory: {
      hostsOf: never('hosts'),
      adminsOf: never('admins'),
      startOf: never('start'),
      emailOf: never('email'),
      orgAdminsOf: never('org admins'),
    },
    alerts: { candidates: () => Promise.resolve([]) },
    orgs: { activeOrgs: () => Promise.resolve([]) },
    feed: { ownAssignments: () => Promise.resolve({ active: true, items: [] }) },
    limiter: { allow: () => Promise.resolve(true) },
    push: { send: never('push') },
    email: { send: never('email') },
    ...over,
  };
  return { rt, docs, logs, identity };
}
