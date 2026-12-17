import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { ImportError } from './errors';
import { NONE } from './commit-course';
import type { StepEnv, StepTally } from './commit-course';
import { MAX_TERMS, REMOVALS_PER_STEP } from './limits';
import {
  requireId,
  dueOf,
  duePath,
  emailIndexPath,
  removalPath,
  sourcePath,
  termPath,
  termsOf,
} from './paths';
import type { ImportDeps, ImportScope } from './ports';
import type { SourceDoc } from './removal-plan';
import { audit, event, identityTrail } from './trail';
import { parseUnitPath } from './unit-path';

interface TermDates {
  readonly startsOn: string;
  readonly endsOn: string;
}

/** Where a removal runs: the roster's own unit and term, nothing else (I9-1). */
export interface RemovalEnv {
  readonly ctx: Ctx;
  readonly s: ImportScope;
  readonly deps: ImportDeps;
  readonly unitPath: string;
  readonly at: { readonly orgId: string; readonly unitId: string; readonly termId: string };
  readonly tag: string;
}

const today = (s: ImportScope): string => s.now().toISOString().slice(0, 10);

/** True when this person still holds a worker role from another, unfinished term's roster. */
async function inOtherTerm(env: RemovalEnv, key: string): Promise<boolean> {
  const { s, at } = env;
  const terms = await s.tx.list<TermDates>(termsOf(at.orgId), MAX_TERMS + 1);
  if (terms.length > MAX_TERMS)
    throw new ImportError('TERM_OVERLAP', 'There are too many terms to check.');
  for (const t of terms) {
    if (t.id === at.termId || t.data.endsOn < today(s)) continue;
    if ((await s.tx.get(sourcePath(at.orgId, at.unitId, t.id, key))) !== undefined) return true;
  }
  return false;
}

/**
 * Closes one person's worker access for THIS term's roster only. Nobody is closed when they hold
 * any other role in the unit, or are on another running term's roster: their record just leaves
 * this term's list and the skip is counted. Returns the closed person's ID, or null.
 */
// @rule R-ACC-011
async function removeOne(
  env: RemovalEnv,
  key: string,
): Promise<{ id: string | null; skipped: boolean }> {
  const { s, at } = env;
  const member = await s.tx.get<SourceDoc>(sourcePath(at.orgId, at.unitId, at.termId, key));
  if (member === undefined) return { id: null, skipped: false };
  s.tx.delete(sourcePath(at.orgId, at.unitId, at.termId, key));
  const index = await s.tx.get<{ pid: string }>(emailIndexPath(at.orgId, member.emailLower));
  if (index === undefined) return { id: null, skipped: true };
  const mine = (await s.tx.listMemberships(at.orgId, index.pid)).find(
    (m) => m.unitId === at.unitId,
  );
  const onlyWorker =
    mine?.data.active === true && mine.data.roles.length === 1 && mine.data.roles[0] === 'worker';
  if (!onlyWorker || (await inOtherTerm(env, key))) return { id: null, skipped: true };
  const written = await env.deps.identity.closeWorker(env.ctx, env.unitPath, index.pid, s.identity);
  await identityTrail(s, at.orgId, written);
  s.tx.set(removalPath(at.orgId, at.unitId, at.termId, index.pid), {
    ...at,
    personId: index.pid,
    status: 'removed',
    at: s.now().toISOString(),
  });
  await event(
    s,
    at.orgId,
    'import.workerRemoved',
    { ...at, personId: index.pid },
    `${env.tag}-${key}`.slice(0, 64),
  );
  return { id: index.pid, skipped: false };
}

export async function removeKeys(env: RemovalEnv, keys: readonly string[]): Promise<StepTally> {
  const removed: string[] = [];
  let skipped = 0;
  for (const key of keys) {
    const out = await removeOne(env, key);
    if (out.id !== null) removed.push(out.id);
    if (out.skipped) skipped++;
  }
  if (removed.length > 0)
    await audit(env.s, env.at.orgId, {
      actorId: env.ctx.pid,
      action: 'import.removed',
      target: env.unitPath,
      after: { role: 'worker', removed: removed.length },
      subjectIds: removed,
      id: env.tag,
    });
  return { ...NONE, removed: removed.length, skipped };
}

const envOf = (e: StepEnv): RemovalEnv => ({
  ctx: e.ctx,
  s: e.s,
  deps: e.deps,
  unitPath: e.unitPath,
  at: { orgId: e.job.orgId, unitId: e.job.unitId, termId: e.job.termId },
  tag: `${e.importId}-${e.step}`,
});

/**
 * One batch of removals. A term that has not started yet closes access at its start: the keys
 * are parked in `removalsDue` and `applyDueRemovals` finishes them.
 */
export async function removalsStep(e: StepEnv, index: number): Promise<StepTally> {
  const { s, job } = e;
  const keys = job.removalKeys.slice(index * REMOVALS_PER_STEP, (index + 1) * REMOVALS_PER_STEP);
  const term = await s.tx.get<TermDates>(termPath(job.orgId, job.termId));
  if (term === undefined) throw new ImportError('NOT_FOUND', 'The term does not exist.');
  if (term.startsOn <= today(s)) return removeKeys(envOf(e), keys);
  for (const key of keys)
    s.tx.set(duePath(job.orgId, job.unitId, job.termId, key), {
      orgId: job.orgId,
      unitId: job.unitId,
      termId: job.termId,
      dueOn: term.startsOn,
    });
  return NONE;
}

/** Finishes parked removals whose term has now started (the scheduled job calls this). */
export async function applyDueRemovals(
  ctx: Ctx,
  unitPath: string,
  termId: string,
  deps: ImportDeps,
): Promise<number> {
  requireRole(ctx, unitPath, 'unit_admin');
  const at = { ...parseUnitPath(unitPath), termId: requireId(termId, 'term') };
  return deps.runtime.transact(async (s) => {
    const term = await s.tx.get<TermDates>(termPath(at.orgId, termId));
    if (term === undefined || term.startsOn > today(s)) return 0;
    const due = (
      await s.tx.list<{ termId: string }>(dueOf(at.orgId, at.unitId), REMOVALS_PER_STEP * 4)
    )
      .filter((d) => d.data.termId === termId)
      .slice(0, REMOVALS_PER_STEP);
    for (const d of due) s.tx.delete(duePath(at.orgId, at.unitId, termId, d.id));
    const keys = due.map((d) => d.id.slice(termId.length + 1));
    const tally = await removeKeys({ ctx, s, deps, unitPath, at, tag: `due-${s.newId()}` }, keys);
    return tally.removed;
  });
}
