import { emit } from '../audit';
import { finishTrail } from './claim';
import { runPath, statePath } from './paths';
import type { HealthDeps, HealthScope } from './ports';
import { reconcileItems } from './reconcile';
import { parseRun, reportOf } from './run-doc';
import type { RunDoc } from './run-doc';
import { allowHealthField } from './trail';
import type { CheckId } from './types';
import { asRecord } from './validate';

type Alerts = [string, Record<string, string | number>][];

/** Queues the one daily notice per unit with new items; a repeat finds the event and does nothing. */
async function noticeUnits(deps: HealthDeps, orgId: string, run: RunDoc): Promise<void> {
  for (const unitId of Object.keys(run.newByUnit)) {
    await deps.runtime.transact(async (s: HealthScope) => {
      const id = `hn-${run.date}-${unitId}`;
      if ((await s.tx.get(`orgs/${orgId}/domainEvents/${id}`)) !== undefined) return;
      const unitPath = `orgs/${orgId}/units/${unitId}`;
      const w = { newId: s.newId, now: s.now, allowField: allowHealthField };
      const event = { type: 'health.attentionNew', payload: { unitPath, runDate: run.date } };
      await emit(s.tx, orgId, event, w, id);
    });
  }
}

/** Counts nights in a row each check was cut short (2 in a row alerts); keeps the last good start. */
function nextState(
  old: Record<string, unknown> | undefined,
  run: RunDoc,
  orgId: string,
  alerts: Alerts,
  lastSuccess: number | undefined,
) {
  const prev = asRecord(old?.['truncatedNights']) ?? {};
  const nights: Record<string, number> = {};
  for (const id of run.plan) {
    const n = typeof prev[id] === 'number' ? prev[id] : 0;
    nights[id] = reportOf(run, id).truncated ? n + 1 : 0;
    if (nights[id] >= 2)
      alerts.push(['health.truncated', { orgId, checkId: id, nights: nights[id] }]);
  }
  return {
    ...(lastSuccess === undefined ? {} : { lastSuccessMs: lastSuccess }),
    truncatedNights: nights,
  };
}

async function writeFinish(
  deps: HealthDeps,
  orgId: string,
  run: RunDoc,
  startedMs: number,
  anyFailed: boolean,
  alerts: Alerts,
): Promise<void> {
  await deps.runtime.transact(async (s) => {
    alerts.length = 0;
    const old = asRecord(await s.tx.get<unknown>(statePath(orgId)));
    const before = old?.['lastSuccessMs'];
    const last = anyFailed ? (typeof before === 'number' ? before : undefined) : startedMs;
    s.tx.set(statePath(orgId), nextState(old, run, orgId, alerts, last));
    const fresh = parseRun(await s.tx.get(runPath(orgId, run.date)));
    const finishedAt = s.now().toISOString();
    const done = { ...fresh, status: 'finished' as const, finishedAt, version: fresh.version + 1 };
    s.tx.set(runPath(orgId, run.date), done);
    await finishTrail(s, orgId, 'health.runFinished', done);
  });
}

/**
 * After the last check: resolves the items no longer seen (only for checks that finished every
 * page), queues the daily notices and writes the final report and the state for the next run.
 */
export async function finishRun(
  deps: HealthDeps,
  orgId: string,
  run: RunDoc,
  startedMs: number,
): Promise<void> {
  const complete = new Set<CheckId>();
  let anyFailed = false;
  for (const id of run.plan) {
    const r = reportOf(run, id);
    if (r.state === 'ok' && !r.truncated) complete.add(id);
    if (r.state === 'failed' || r.failed > 0) anyFailed = true;
  }
  const how = deps.resolvedHow ?? (() => Promise.resolve('condition_cleared' as const));
  await reconcileItems(deps.runtime, orgId, complete, run.startedAt, how, deps.log);
  await noticeUnits(deps, orgId, run);
  const alerts: Alerts = [];
  await writeFinish(deps, orgId, run, startedMs, anyFailed, alerts);
  for (const [m, d] of alerts) deps.log(m, d);
}
