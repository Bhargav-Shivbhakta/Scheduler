import {
  eraseOverdue,
  eraseTester,
  purgeOverdue,
  erasePending,
  lapsedInvites,
  removeTester,
  TrialRefusal,
  type OrgDoc,
  type PersonDoc,
} from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
import type { Runtime } from './identity-handlers';
import { trialOrgId, type TrialConfig } from './trial-handlers';

/** What the erase needs outside a transaction: the data under a person (devices, feed tokens). */
export interface TrialErasePort {
  deletePersonTree(orgId: string, pid: string): Promise<void>;
  /** Deletes the tester's Identity Platform user (it holds the email); returns 1 if it existed. */
  deleteAuthUser(uid: string): Promise<number>;
  /**
   * Deletes the tester's outbox entries (queued emails and pushes included) and replaces their ID
   * in audit entries with the placeholder `removed-tester`, keeping the entries; returns counts.
   */
  scrub(orgId: string, pid: string): Promise<{ outbox: number; audit: number }>;
}

export interface JobSummary {
  readonly done: number;
  readonly failed: number;
}
const NONE: JobSummary = { done: 0, failed: 0 };
const SYSTEM = { uid: 'system-trial-jobs' };

async function trialOrOnNone<T>(rt: Runtime, fn: (orgId: string) => Promise<T>, none: T) {
  try {
    return await rt.transact(async (deps) => fn(await trialOrgId(deps)));
  } catch (e) {
    if (e instanceof TrialRefusal) return none;
    throw e;
  }
}

/**
 * Daily: removes and queues the erase of every invite not agreed to within 14 days. Each tester
 * is its own transaction, so one failure never stops the others (R-ACC-022).
 */
// @rule R-ACC-022
export async function runTrialLapse(rt: Runtime, cfg: TrialConfig): Promise<JobSummary> {
  const found = await trialOrOnNone(
    rt,
    async (orgId) => ({ orgId, due: await lapsedInvitesOf(rt, orgId) }),
    undefined,
  );
  if (found === undefined) return NONE;
  let done = 0;
  let failed = 0;
  for (const { email } of found.due) {
    try {
      await rt.transact(async (deps) => {
        const w = await removeTester(SYSTEM, found.orgId, { email, erase: true }, cfg, deps);
        await writeTrail(deps, found.orgId, w);
      });
      done += 1;
    } catch {
      failed += 1;
    }
  }
  return { done, failed };
}

const lapsedInvitesOf = (rt: Runtime, orgId: string) =>
  rt.transact((deps) => lapsedInvites(orgId, deps));

/**
 * Daily: erases every removed tester queued for erase (the deadline is 7 days; the job takes
 * them as soon as it runs). Each is its own transaction after its person data is deleted.
 */
// @rule R-ACC-022
export async function runTrialErase(rt: Runtime, port: TrialErasePort): Promise<JobSummary> {
  const found = await trialOrOnNone(
    rt,
    async (orgId) => ({ orgId, pids: await rt.transact((d) => erasePending(orgId, d)) }),
    undefined,
  );
  if (found === undefined) return NONE;
  let done = 0;
  let failed = 0;
  for (const pid of found.pids) {
    try {
      await eraseOne(rt, port, found.orgId, pid);
      done += 1;
    } catch {
      failed += 1;
    }
  }
  return { done, failed };
}

export interface TrialAlert {
  readonly kind: 'erase_failed' | 'erase_overdue' | 'purge_overdue';
  readonly count: number;
}

/**
 * Alerts for a missed deletion deadline: a failed erase, an erase past its 7-day deadline, and a
 * purge not run 5 days after `trialEndsAt`. Each is written to `system/trialAlerts/{id}` and
 * logged at error level, which the project's log-based alert turns into an email (R-ACC-025).
 */
// @rule R-ACC-025
export async function runTrialAlerts(
  rt: Runtime,
  summary: JobSummary,
  log: (message: string, detail: Record<string, unknown>) => void,
): Promise<TrialAlert[]> {
  const found = await trialOrOnNone(
    rt,
    async (orgId) =>
      rt.transact(async (deps) => {
        const org = await deps.tx.get<OrgDoc>(`orgs/${orgId}`);
        const late = await eraseOverdue(orgId, deps);
        return { late: late.length, purge: purgeOverdue(org?.trialEndsAt, deps.now()) };
      }),
    undefined,
  );
  const alerts: TrialAlert[] = [];
  if (summary.failed > 0) alerts.push({ kind: 'erase_failed', count: summary.failed });
  if (found !== undefined && found.late > 0)
    alerts.push({ kind: 'erase_overdue', count: found.late });
  if (found?.purge === true) alerts.push({ kind: 'purge_overdue', count: 1 });
  for (const a of alerts) {
    log('trial deletion deadline missed', { kind: a.kind, count: a.count });
    await rt.transact((deps) => {
      deps.tx.set(`system/trialAlerts/${deps.newId()}`, { ...a, at: deps.now().toISOString() });
      return Promise.resolve();
    });
  }
  return alerts;
}

/** One tester: Auth user and outbox first, then their data, then the records, in this order. */
async function eraseOne(rt: Runtime, port: TrialErasePort, orgId: string, pid: string) {
  const person = await rt.transact((d) => d.tx.get<PersonDoc>(`orgs/${orgId}/people/${pid}`));
  const uid = person?.authUid ?? null;
  const removed = {
    authUsers: uid === null ? 0 : await port.deleteAuthUser(uid),
    ...(await port.scrub(orgId, pid)),
  };
  await port.deletePersonTree(orgId, pid);
  await rt.transact(async (deps) => {
    const out = await eraseTester(orgId, pid, deps, removed);
    if (out === undefined) return;
    // The entry names the placeholder, never the person (L17-3).
    const entry = {
      actorId: SYSTEM.uid,
      action: 'trialAdmin.erase',
      target: `orgs/${orgId}/people/removed-tester`,
      before: null,
      after: { erase: 'done' },
      at: out.at,
    };
    await writeTrail(deps, orgId, { audit: [entry], events: [] });
  });
}
