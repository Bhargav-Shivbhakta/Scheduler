import { MemoryFirestore } from './memory-firestore.fakes';
import { MemoryRuntime, seedRuntime } from './memory-runtime.fakes';
import { callableCode } from './identity-handlers';
import { firestoreAccessSource } from './access-source-firestore';
import type { AccessRuntimes } from './access-handlers';

export const UNIT = 'orgs/orgA/units/u1';
const stamp = {
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: 'seed',
};

/** Every call to the release function, in order. */
export const releases: unknown[][] = [];
export const releaseResult = { fail: false, released: 2 };

/** Replaces Booking's release with a recorder; call from `vi.mock('@scheduler/engine-booking', …)`. */
export const releaseMock = async (original: () => Promise<object>) => ({
  ...(await original()),
  releaseAllForPerson: (...args: unknown[]) => {
    releases.push(args);
    if (releaseResult.fail) return Promise.reject(new Error('boom'));
    return Promise.resolve({ released: releaseResult.released, skipped: 0, voided: 0 });
  },
});

export interface AccessWorld {
  readonly rt: MemoryRuntime;
  readonly runtimes: AccessRuntimes;
  readonly docs: Map<string, object>;
}

/** Org A with a coordinator (token `tC`), a term ending 2026-05-21, and the in-memory Firestore on the same documents. */
export function accessWorld(): AccessWorld {
  const rt = new MemoryRuntime();
  seedRuntime(rt);
  releases.length = 0;
  releaseResult.fail = false;
  const org = rt.docs.get('orgs/orgA') as object;
  rt.put('orgs/orgA', { ...org, allowedEmailDomains: ['a.test'], kind: 'standard' });
  rt.put('orgs/orgA/public/profile', { timezone: 'America/Los_Angeles' });
  rt.put('orgs/orgA/policy/current', { softWeeklyMinutes: 1200 });
  rt.put('orgs/orgA/terms/t1', { name: 'Spring', startsOn: '2026-01-05', endsOn: '2026-05-21' });
  const person = rt.docs.get('orgs/orgA/people/workerA') as object;
  rt.put('orgs/orgA/people/coordA', {
    ...person,
    emailLower: 'coord@a.test',
    authUid: 'uid-coordA',
  });
  rt.put('orgs/orgA/emailIndex/coord@a.test', { pid: 'coordA' });
  rt.put(`${UNIT}/memberships/coordA`, {
    orgId: 'orgA',
    personId: 'coordA',
    roles: ['unit_admin'],
    active: true,
    ...stamp,
  });
  const t = rt.tokens.get('tW') as never as Record<string, unknown>;
  rt.tokens.set('tC', { ...t, uid: 'uid-coordA', pid: 'coordA' } as never);
  const source = firestoreAccessSource(new MemoryFirestore(rt.docs).asFirestore());
  return { rt, docs: rt.docs, runtimes: { identity: rt, booking: {} as never, source } };
}

/** The callable code of a rejected call, or `ok`. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return callableCode(e).appCode ?? callableCode(e).code;
  }
  return 'ok';
}

/** A worker membership with a window, for the jobs. */
export function putWorker(
  w: AccessWorld,
  pid: string,
  access: Record<string, unknown>,
  active = true,
): string {
  const path = `${UNIT}/memberships/${pid}`;
  const person = w.docs.get('orgs/orgA/people/workerA') as object;
  w.rt.put(`orgs/orgA/people/${pid}`, {
    ...person,
    emailLower: `${pid}@a.test`,
    authUid: `uid-${pid}`,
  });
  w.rt.put(path, {
    orgId: 'orgA',
    personId: pid,
    roles: ['worker'],
    active,
    version: 1,
    workerAccess: {
      kind: 'temporary',
      termIds: [],
      setBy: 'coordinator',
      noticeSentFor: null,
      ...access,
    },
    ...stamp,
  });
  return path;
}

export const outbox = (w: AccessWorld, kind: string): [string, Record<string, unknown>][] =>
  [...w.docs].filter(
    ([p, d]) => p.includes('/outbox/') && (d as { kind?: string }).kind === kind,
  ) as never;

export const audits = (w: AccessWorld, action: string): object[] =>
  [...w.docs]
    .filter(([p, d]) => p.includes('/audit/') && (d as { action?: string }).action === action)
    .map(([, d]) => d);
