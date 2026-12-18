import { record } from '../audit';
import { localTime } from './clock';
import { recordInvalid } from './errors';
import { runPath, statePath } from './paths';
import type { HealthScope, HealthTx, OrgFacts } from './ports';
import { parseRun } from './run-doc';
import type { RunDoc } from './run-doc';
import { decideStart } from './schedule';
import { allowHealthField, HEALTH_ACTOR } from './trail';
import { CHECKS } from './registry';
import { LEASE_MS } from './types';
import { asRecord } from './validate';

export type Claim =
  | { readonly mode: 'none' }
  | { readonly mode: 'missed'; readonly date: string }
  | { readonly mode: 'skipped'; readonly date: string }
  | { readonly mode: 'run'; readonly run: RunDoc; readonly facts: OrgFacts };

export const RUN_CATEGORY = 'bookings';

/**
 * The organization's status and kind (`orgs/{o}`) and its time zone (`orgs/{o}/public/profile`,
 * `timezone`, where Hours reads it too). A missing or wrong value is RECORD_INVALID, never guessed.
 */
export async function loadOrgFacts(tx: HealthTx, orgId: string): Promise<OrgFacts> {
  const org = asRecord(await tx.get<unknown>(`orgs/${orgId}`));
  const profile = asRecord(await tx.get<unknown>(`orgs/${orgId}/public/profile`));
  const ok =
    org !== undefined &&
    typeof org['status'] === 'string' &&
    typeof profile?.['timezone'] === 'string';
  if (!ok) throw recordInvalid('organization');
  return {
    status: org['status'] as string,
    timeZone: profile['timezone'] as string,
    kind: org['kind'] === 'trial' ? 'trial' : 'standard',
  };
}

const empty = (date: string, status: RunDoc['status'], nowMs: number, sinceMs: number): RunDoc => ({
  date,
  status,
  startedAt: new Date(nowMs).toISOString(),
  sinceMs,
  leaseUntilMs: nowMs + LEASE_MS,
  plan: status === 'running' ? CHECKS.map((c) => c.id) : [],
  checks: {},
  fixedBy: {},
  newByUnit: {},
  fixAuditIds: [],
  version: 1,
});

async function trail(scope: HealthScope, orgId: string, action: string, run: RunDoc) {
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  const entry = {
    actorId: HEALTH_ACTOR,
    action,
    target: runPath(orgId, run.date),
    categories: [RUN_CATEGORY],
    after: { runDate: run.date, status: run.status },
  };
  await record(scope.tx, orgId, entry, deps);
}

/**
 * Decides in one transaction whether this tick starts, resumes or skips the organization's run.
 * The marker is created with create-only, so two ticks racing give exactly one run (R-HLT-001).
 * A run whose lease has run out (a crash) is resumed; a live one is left alone.
 */
// @rule R-HLT-001
export async function claimRun(scope: HealthScope, orgId: string, nowMs: number): Promise<Claim> {
  const org = asRecord(await scope.tx.get<unknown>(`orgs/${orgId}`));
  if (
    org?.['status'] === 'pending' &&
    (await scope.tx.get(`orgs/${orgId}/public/profile`)) === undefined
  )
    return { mode: 'none' };
  const facts = await loadOrgFacts(scope.tx, orgId);
  const date = localTime(nowMs, facts.timeZone).date;
  const marker = await scope.tx.get<unknown>(runPath(orgId, date));
  const decision = decideStart(nowMs, facts.timeZone, marker !== undefined);
  if (decision.action === 'wait') return { mode: 'none' };
  if (decision.action === 'exists') {
    const run = parseRun(marker);
    if (run.status !== 'running' || run.leaseUntilMs >= nowMs) return { mode: 'none' };
    const taken = { ...run, leaseUntilMs: nowMs + LEASE_MS, version: run.version + 1 };
    scope.tx.set(runPath(orgId, date), taken);
    return { mode: 'run', run: taken, facts };
  }
  if (facts.status !== 'active') {
    scope.tx.create(runPath(orgId, date), empty(date, 'skipped_inactive', nowMs, 0));
    return { mode: 'skipped', date };
  }
  if (decision.action === 'missed') {
    scope.tx.create(runPath(orgId, date), empty(date, 'missed', nowMs, 0));
    return { mode: 'missed', date };
  }
  const state = asRecord(await scope.tx.get<unknown>(statePath(orgId)));
  const since = typeof state?.['lastSuccessMs'] === 'number' ? state['lastSuccessMs'] : 0;
  const run = empty(date, 'running', nowMs, since);
  scope.tx.create(runPath(orgId, date), run);
  await trail(scope, orgId, 'health.runStarted', run);
  return { mode: 'run', run, facts };
}

export const finishTrail = trail;
