import { emit, record } from '../audit';
import type { AuditTx } from '../audit';
import { fixesPath, nightsPath, correctionPath, itemId, runPath } from './paths';
import type { HealthLog, HealthScope } from './ports';
import { parseRun, withFix } from './run-doc';
import { minusDays } from './schedule';
import { allowHealthField, HEALTH_ACTOR } from './trail';
import { REPEAT_WINDOW_MS } from './types';
import type { CheckId, FixInput } from './types';
import { asRecord } from './validate';

export interface Alert {
  readonly message: string;
  readonly detail: Readonly<Record<string, string | number>>;
}

export interface FixEnv {
  readonly orgId: string;
  readonly runDate: string;
  readonly nowMs: number;
  /** Alerts collected inside the transaction; the caller logs them only after it commits. */
  readonly alerts: Alert[];
}

const FIX_NIGHTS_ALERT = 3;

/** Repeat tracking: the fix times of the last 7 days for one target (R-HLT-009). */
// @rule R-HLT-009
async function noteTarget(
  tx: AuditTx & { set(p: string, d: object): void },
  env: FixEnv,
  id: CheckId,
  target: string,
) {
  const path = fixesPath(env.orgId, id, target);
  const old = asRecord(await tx.get(path));
  const kept = Array.isArray(old?.['times'])
    ? (old['times'] as unknown[]).filter(
        (t): t is string => typeof t === 'string' && env.nowMs - Date.parse(t) < REPEAT_WINDOW_MS,
      )
    : [];
  const sameRun = old?.['lastRun'] === env.runDate;
  const times = sameRun ? kept : [...kept, new Date(env.nowMs).toISOString()];
  tx.set(path, { checkId: id, times, lastRun: env.runDate });
  if (!sameRun && times.length >= 2)
    env.alerts.push({
      message: 'health.repeatFix',
      detail: { orgId: env.orgId, checkId: id, count: times.length },
    });
}

/** The same check fixing anything on 3 or more of the last 7 nights (R-HLT-009). */
// @rule R-HLT-009
async function noteNight(
  tx: AuditTx & { set(p: string, d: object): void },
  env: FixEnv,
  id: CheckId,
) {
  const path = nightsPath(env.orgId, id);
  const old = asRecord(await tx.get(path));
  const oldest = minusDays(env.runDate, 6);
  const dates = Array.isArray(old?.['dates'])
    ? (old['dates'] as unknown[]).filter((d): d is string => typeof d === 'string' && d >= oldest)
    : [];
  if (dates.includes(env.runDate)) return;
  const next = [...dates, env.runDate];
  tx.set(path, { checkId: id, dates: next });
  if (next.length >= FIX_NIGHTS_ALERT)
    env.alerts.push({
      message: 'health.repeatCheck',
      detail: { orgId: env.orgId, checkId: id, nights: next.length },
    });
}

/** The worker's own record of the change and the one notice per person per run (R-HLT-010, L15-1). */
async function noteCorrection(
  scope: HealthScope,
  env: FixEnv,
  fix: FixInput & { personId: string },
) {
  const { tx } = scope;
  const { orgId, runDate } = env;
  const id = `${runDate}_${itemId(fix.checkId, fix.targetPath)}`;
  tx.set(correctionPath(orgId, fix.personId, id), {
    date: runDate,
    checkId: fix.checkId,
    before: fix.change?.before ?? '',
    after: fix.change?.after ?? '',
    at: new Date(env.nowMs).toISOString(),
  });
  const eventId = `hc-${runDate}-${fix.personId}`;
  if ((await tx.get(`orgs/${orgId}/domainEvents/${eventId}`)) !== undefined) return;
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  const event = { type: 'health.recordCorrected', payload: { personId: fix.personId, runDate } };
  await emit(tx, orgId, event, deps, eventId);
}

/**
 * Records one automatic fix inside the fix's own transaction: the audit entry (actor `system`,
 * cause `health.{id}`, before and after), the run's count and audit ID, the repeat counters and
 * the person's visibility (R-HLT-002, R-HLT-009, R-HLT-010).
 */
// @rule R-HLT-002
// @rule R-HLT-010
export async function recordFix(scope: HealthScope, env: FixEnv, fix: FixInput): Promise<void> {
  const { tx } = scope;
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  const run = parseRun(await tx.get(runPath(env.orgId, env.runDate)));
  const entry = {
    actorId: HEALTH_ACTOR,
    action: 'health.fixed',
    target: fix.targetPath,
    categories: [fix.category],
    reason: `health.${fix.checkId}`,
    ...(fix.change === undefined
      ? {}
      : { before: { value: fix.change.before }, after: { value: fix.change.after } }),
    ...(fix.personId === undefined ? {} : { subjectIds: [fix.personId] }),
  };
  const auditId = await record(tx, env.orgId, entry, deps);
  tx.set(runPath(env.orgId, env.runDate), withFix(run, fix.checkId, auditId));
  await noteTarget(tx, env, fix.checkId, fix.targetPath);
  await noteNight(tx, env, fix.checkId);
  if (fix.personId !== undefined && fix.change !== undefined)
    await noteCorrection(scope, env, { ...fix, personId: fix.personId });
}

export const flushAlerts = (log: HealthLog, alerts: readonly Alert[]): void => {
  for (const a of alerts) log(a.message, a.detail);
};

/**
 * Records fixes made by an existing sweeper's own engine function (H-01, H-09, H-11, H-12), which
 * runs its own transactions and audits its own writes: the engine counts them in the run report
 * and in the night counter, but cannot name each target (so `health.repeatFix` cannot see them).
 */
// @rule R-HLT-002
export async function recordSweep(
  scope: HealthScope,
  env: FixEnv,
  checkId: CheckId,
  count: number,
): Promise<void> {
  if (!Number.isSafeInteger(count) || count < 1) return;
  const { tx } = scope;
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  const path = runPath(env.orgId, env.runDate);
  const run = parseRun(await tx.get(path));
  const entry = {
    actorId: HEALTH_ACTOR,
    action: 'health.swept',
    target: path,
    categories: ['bookings'],
    reason: `health.${checkId}`,
    after: { checkId, count },
  };
  const auditId = await record(tx, env.orgId, entry, deps);
  tx.set(path, withFix(run, checkId, auditId, count));
  await noteNight(tx, env, checkId);
}
