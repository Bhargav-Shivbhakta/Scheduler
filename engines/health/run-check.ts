import { upsertItem } from './attention';
import { flushAlerts, recordFix, recordSweep } from './record-fix';
import type { Alert, FixEnv } from './record-fix';
import { runPath } from './paths';
import type { CheckContext, CheckPage, CheckPort, HealthDeps, HealthScope } from './ports';
import { parseRun, withReport } from './run-doc';
import { EMPTY_REPORT, MAX_PAGES, PAGE_SIZE, RUN_LIMIT_MS } from './types';
import type { CheckReport } from './types';

export interface RunEnv {
  readonly orgId: string;
  readonly runDate: string;
  readonly sinceMs: number;
  readonly startedMs: number;
  readonly holdsReadable: boolean;
}

/** A transaction whose alerts are logged only after it commits; a retry starts with none. */
function alertingTransact(deps: HealthDeps, env: RunEnv, nowMs: () => number) {
  const bound = new WeakMap<HealthScope, FixEnv>();
  const transact: CheckContext['transact'] = async (fn) => {
    const alerts: Alert[] = [];
    const out = await deps.runtime.transact((scope) => {
      alerts.length = 0;
      const mine = { ...scope };
      bound.set(mine, { orgId: env.orgId, runDate: env.runDate, nowMs: nowMs(), alerts });
      return fn(mine);
    });
    flushAlerts(deps.log, alerts);
    return out;
  };
  const fix: CheckContext['recordFix'] = (scope, input) => {
    const fixEnv = bound.get(scope);
    if (fixEnv === undefined) throw new Error('A fix must be recorded inside ctx.transact.');
    return recordFix(scope, fixEnv, input);
  };
  const sweep: CheckContext['recordSweep'] = (scope, checkId, count) => {
    const fixEnv = bound.get(scope);
    if (fixEnv === undefined) throw new Error('A fix must be recorded inside ctx.transact.');
    return recordSweep(scope, fixEnv, checkId, count);
  };
  return { transact, fix, sweep };
}

const FAILED_ITEM = 'health.itemFailed';

/** Lists one page's findings; one bad finding fails alone and the rest are stored (R-HLT-011). */
async function storeNeeds(
  deps: HealthDeps,
  env: RunEnv,
  page: CheckPage,
  tx: CheckContext['transact'],
): Promise<{ stored: number; failed: number }> {
  let stored = 0;
  let failed = 0;
  for (const finding of page.needs) {
    try {
      const result = await tx((s) => upsertItem(s, env.orgId, env.runDate, finding));
      if (result === 'capped') deps.log('health.attentionCap', { orgId: env.orgId });
      stored += 1;
    } catch {
      failed += 1;
      deps.log(FAILED_ITEM, { orgId: env.orgId, checkId: finding.checkId });
    }
  }
  return { stored, failed };
}

/**
 * Runs one check page by page (100 per page, at most 50 pages, and never past the run's 50
 * minutes) and returns its report. A check that stops early reports `truncated`, and the next
 * run continues it (R-HLT-011).
 */
export async function runCheck(
  port: CheckPort,
  deps: HealthDeps,
  env: RunEnv,
): Promise<CheckReport> {
  const nowMs = () => deps.now().getTime();
  const { transact, fix, sweep } = alertingTransact(deps, env, nowMs);
  let report: CheckReport = { ...EMPTY_REPORT, state: 'ok' };
  let cursor: string | undefined;
  for (let pages = 0; ; pages += 1) {
    if (pages >= MAX_PAGES || nowMs() - env.startedMs >= RUN_LIMIT_MS)
      return { ...report, truncated: true };
    const ctx: CheckContext = {
      orgId: env.orgId,
      runDate: env.runDate,
      sinceMs: env.sinceMs,
      cursor,
      limit: PAGE_SIZE,
      nowMs: nowMs(),
      holdsReadable: env.holdsReadable,
      transact,
      recordFix: fix,
      recordSweep: sweep,
    };
    const page = await port.run(ctx);
    const kept = await storeNeeds(deps, env, page, transact);
    report = {
      ...report,
      checked: report.checked + page.checked,
      needsPerson: report.needsPerson + kept.stored,
      skippedHeld: report.skippedHeld + page.skippedHeld,
      failed: report.failed + page.failed + kept.failed,
      expired: report.expired + (page.expired ?? 0),
    };
    if (page.next === undefined) return report;
    cursor = page.next;
  }
}

/** Saves a check's report in the run document, keeping the fixes already counted. */
export async function saveReport(
  deps: HealthDeps,
  orgId: string,
  date: string,
  id: CheckPort['id'],
  report: CheckReport,
): Promise<void> {
  await deps.runtime.transact(async (s) => {
    const run = parseRun(await s.tx.get(runPath(orgId, date)));
    s.tx.set(runPath(orgId, date), withReport(run, id, { ...report, fixed: run.fixedBy[id] ?? 0 }));
  });
}
