import { claimRun } from './claim';
import { finishRun } from './finish';
import type { Claim } from './claim';
import { runPath } from './paths';
import type { HealthDeps } from './ports';
import { checkById } from './registry';
import { runCheck, saveReport } from './run-check';
import type { RunEnv } from './run-check';
import { parseRun, reportOf } from './run-doc';
import type { RunDoc } from './run-doc';
import { EMPTY_REPORT, RUN_LIMIT_MS } from './types';
import type { CheckId, CheckReport } from './types';
import { nowMs as clock, parseOrgPath } from './validate';

const FINISHED: ReadonlySet<CheckReport['state']> = new Set([
  'ok',
  'failed',
  'not_wired',
  'skipped_holds',
]);

async function holdsOf(deps: HealthDeps, orgId: string): Promise<boolean> {
  try {
    return await deps.holdsReadable(orgId);
  } catch {
    return false;
  }
}

async function runOne(id: CheckId, deps: HealthDeps, env: RunEnv): Promise<CheckReport> {
  const port = deps.checks.find((c) => c.id === id);
  if (port === undefined) return { ...EMPTY_REPORT, state: 'not_wired' };
  if (checkById(id)?.deletes === true && !env.holdsReadable)
    return { ...EMPTY_REPORT, state: 'skipped_holds' };
  try {
    return await runCheck(port, deps, env);
  } catch {
    deps.log('health.checkFailed', { orgId: env.orgId, checkId: id });
    return { ...EMPTY_REPORT, state: 'failed', failed: 1 };
  }
}

/**
 * Runs every check of the plan that is not yet finished, one try each, then settles the attention
 * lists, queues the daily notices and writes the report (R-HLT-011). A resumed run skips the
 * checks it already reported, so a crash part-way reports the whole outcome (checklist 31).
 */
// @rule R-HLT-011
export async function executeRun(orgId: string, claimed: RunDoc, deps: HealthDeps): Promise<void> {
  const startedMs = Date.parse(claimed.startedAt);
  const holdsReadable = await holdsOf(deps, orgId);
  if (!holdsReadable) deps.log('health.holdsUnreadable', { orgId });
  const env: RunEnv = {
    orgId,
    runDate: claimed.date,
    sinceMs: claimed.sinceMs,
    startedMs,
    holdsReadable,
  };
  for (const id of claimed.plan) {
    const current = parseRun(
      await deps.runtime.transact((s) => s.tx.get(runPath(orgId, claimed.date))),
    );
    if (FINISHED.has(reportOf(current, id).state)) continue;
    const cut = deps.now().getTime() - startedMs >= RUN_LIMIT_MS;
    const report = cut ? { ...EMPTY_REPORT, truncated: true } : await runOne(id, deps, env);
    await saveReport(deps, orgId, claimed.date, id, report);
  }
  const final = parseRun(
    await deps.runtime.transact((s) => s.tx.get(runPath(orgId, claimed.date))),
  );
  await finishRun(deps, orgId, final, startedMs);
}

/** One 15-minute tick for one organization (R-HLT-001). */
export async function tickOrg(orgId: string, deps: HealthDeps): Promise<Claim['mode']> {
  parseOrgPath(`orgs/${orgId}`);
  const nowMs = clock(deps.now);
  const claim = await deps.runtime.transact((s) => claimRun(s, orgId, nowMs));
  if (claim.mode === 'missed') deps.log('health.missed', { orgId, date: claim.date });
  if (claim.mode === 'run') await executeRun(orgId, claim.run, deps);
  return claim.mode;
}

/** The scheduled tick: every organization in its own try, so one failing org never stops the rest. */
export async function runDueOrgs(deps: HealthDeps): Promise<{ orgs: number; failed: number }> {
  let orgs = 0;
  let failed = 0;
  let after: string | undefined;
  for (;;) {
    const page = await deps.orgs.page(after);
    for (const orgId of page.ids) {
      orgs += 1;
      try {
        await tickOrg(orgId, deps);
      } catch {
        failed += 1;
        deps.log('health.orgFailed', { orgId });
      }
    }
    if (page.next === undefined) return { orgs, failed };
    after = page.next;
  }
}
