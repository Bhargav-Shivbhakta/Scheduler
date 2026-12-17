import {
  eraseTester,
  erasePending,
  lapsedInvites,
  removeTester,
  TrialRefusal,
  type Written,
} from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
import type { Runtime } from './identity-handlers';
import { trialOrgId, type TrialConfig } from './trial-handlers';

/** What the erase needs outside a transaction: the data under a person (devices, feed tokens). */
export interface TrialErasePort {
  deletePersonTree(orgId: string, pid: string): Promise<void>;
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
      await port.deletePersonTree(found.orgId, pid);
      await rt.transact(async (deps) => {
        const out = await eraseTester(found.orgId, pid, deps);
        if (out === undefined) return;
        const audit: Written<null> = {
          value: null,
          audit: [
            {
              actorId: SYSTEM.uid,
              action: 'trialAdmin.erase',
              target: `orgs/${found.orgId}/people/${pid}`,
              before: null,
              after: { erase: 'done' },
              at: out.at,
            },
          ],
          events: [],
        };
        await writeTrail(deps, found.orgId, audit);
      });
      done += 1;
    } catch {
      failed += 1;
    }
  }
  return { done, failed };
}
