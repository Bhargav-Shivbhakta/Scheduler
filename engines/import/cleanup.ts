import type { Ctx } from '../identity';
import { commitImport } from './commit';
import { purgeStaging } from './commit-final';
import { destroyFile } from './destroy';
import type { DestroyReason } from './destroy';
import { loadJob, saveJob } from './job';
import { deferJob, deferredUntil } from './defer';
import { deletionBlocked, held } from './holds';
import type { ImportDeps, ImportHold } from './ports';
import { audit, event } from './trail';
import type { JobStatus } from './types';

export interface JobRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly importId: string;
}

/**
 * The store queries the scheduled job needs. Each filters on status first and applies `limit`
 * after the filter, so finished jobs can never push waiting ones out of a sweep (T-54 (4)).
 */
export interface JobQuery {
  /** Jobs in `staging` or `review` whose `expiresAt` has passed. */
  expired(nowIso: string, limit: number): Promise<readonly JobRef[]>;
  /** Finished jobs (committed, refused, abandoned, failed) whose raw file is still recorded. */
  filesLeft(nowIso: string, limit: number): Promise<readonly JobRef[]>;
  /** Jobs left `committing` since before `olderThanIso`. */
  stuck(olderThanIso: string, nowIso: string, limit: number): Promise<readonly JobRef[]>;
}

export interface SweepResult {
  readonly abandoned: number;
  readonly held: number;
  /** Jobs left alone because their legal holds could not be read. */
  readonly unreadable: number;
  readonly filesDeleted: number;
  /** Stuck commits that were resumed and finished. */
  readonly resumed: number;
  /** Stuck commits given up on after the last resume failed. */
  readonly failed: number;
}

/** A stuck commit is resumed this many times, then the job is marked failed (T-54 (7)). */
export const MAX_RESUMES = 3;

/** The scheduled jobs act as the system: a unit admin of exactly the unit they work on. */
export const systemCtx = (orgId: string, unitId: string): Ctx => ({
  orgId,
  pid: 'system',
  oa: false,
  units: { [unitId]: ['unit_admin'] },
});

const REASON: Partial<Record<JobStatus, DestroyReason>> = {
  committed: 'committed',
  refused: 'refused',
  abandoned: 'abandoned',
  failed: 'failed',
};

const FINISHED: readonly JobStatus[] = [
  'committed',
  'abandoned',
  'refused',
  'failed',
  'committing',
];

async function abandon(deps: ImportDeps, r: JobRef): Promise<boolean> {
  const ok = await deps.runtime.transact(async (s) => {
    const job = await loadJob(s, r.orgId, r.unitId, r.importId);
    if (FINISHED.includes(job.status)) return false;
    saveJob(s, r.importId, { ...job, status: 'abandoned', expiresAt: null }, 'system');
    return true;
  });
  if (!ok) return false;
  await destroyFile(deps, r.orgId, r.unitId, r.importId, 'abandoned');
  await purgeStaging(deps, r);
  return true;
}

async function deleteLeftFile(deps: ImportDeps, r: JobRef): Promise<boolean> {
  const job = await deps.runtime.transact((s) => loadJob(s, r.orgId, r.unitId, r.importId));
  const reason = REASON[job.status];
  if (reason === undefined) return false;
  await destroyFile(deps, r.orgId, r.unitId, r.importId, reason);
  await purgeStaging(deps, r);
  return true;
}

/** Counts one more failed resume; true when this was the last allowed one. */
async function countResume(deps: ImportDeps, r: JobRef): Promise<boolean> {
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, r.orgId, r.unitId, r.importId);
    if (job.status !== 'committing') return false;
    const resumes = (job.resumes ?? 0) + 1;
    const wait = deferredUntil(s.now().getTime(), resumes - 1);
    saveJob(s, r.importId, { ...job, resumes, deferredUntil: wait }, 'system');
    return resumes > MAX_RESUMES;
  });
}

/** Gives up on a commit that will not finish: the job is `failed`, its data deleted, ops told. */
async function giveUp(deps: ImportDeps, r: JobRef): Promise<void> {
  await deps.runtime.transact(async (s) => {
    const job = await loadJob(s, r.orgId, r.unitId, r.importId);
    saveJob(s, r.importId, { ...job, status: 'failed', expiresAt: null }, 'system');
    const target = `orgs/${r.orgId}/units/${r.unitId}/imports/${r.importId}`;
    await audit(s, r.orgId, {
      actorId: 'system',
      action: 'import.failed',
      target,
      after: { kind: job.kind, status: 'failed' },
    });
    await event(
      s,
      r.orgId,
      'import.commitFailed',
      { orgId: r.orgId, unitId: r.unitId, importId: r.importId },
      `fail-${r.importId}`,
    );
  });
  if (await deletionBlocked(deps, r)) return;
  await destroyFile(deps, r.orgId, r.unitId, r.importId, 'failed');
  await purgeStaging(deps, r);
}

/**
 * Resumes a stuck commit as the system (every step is idempotent). After the last allowed resume
 * fails the job is marked failed and its raw file and staged names are deleted, unless a legal
 * hold applies. Returns `resumed`, `failed` or `waiting`.
 */
async function resume(deps: ImportDeps, r: JobRef): Promise<'resumed' | 'failed' | 'waiting'> {
  const now = await deps.runtime
    .transact((s) => loadJob(s, r.orgId, r.unitId, r.importId))
    .catch(() => null);
  if (now === null || now.status !== 'committing') return 'waiting';
  const unitPath = `orgs/${r.orgId}/units/${r.unitId}`;
  try {
    await commitImport(systemCtx(r.orgId, r.unitId), { unitPath, importId: r.importId }, deps);
    return 'resumed';
  } catch {
    if (!(await countResume(deps, r))) return 'waiting';
    await giveUp(deps, r);
    return 'failed';
  }
}

export interface SweepOptions {
  readonly nowIso: string;
  readonly limit: number;
  readonly stuckAfterIso: string;
}

/**
 * Abandoned imports (and their staged rows and raw file) are deleted after 7 days; finished jobs
 * whose file is still there get it deleted; stuck commits are resumed (T-54). Every deletion
 * waits for legal holds, and a job whose holds cannot be read is left alone.
 */
export async function sweepImports(
  deps: ImportDeps,
  query: JobQuery,
  opts: SweepOptions,
): Promise<SweepResult> {
  const t = { abandoned: 0, held: 0, unreadable: 0, filesDeleted: 0, resumed: 0, failed: 0 };
  const cache = new Map<string, Promise<readonly ImportHold[] | null>>();
  const holdsOf = (r: JobRef) => {
    const key = `${r.orgId}/${r.unitId}`;
    if (!cache.has(key))
      cache.set(
        key,
        deps.holds(r.orgId, r.unitId).catch(() => null),
      );
    return cache.get(key) as Promise<readonly ImportHold[] | null>;
  };
  const allowed = async (r: JobRef): Promise<boolean> => {
    const holds = await holdsOf(r);
    if (holds === null) t.unreadable++;
    else if (held(holds)) t.held++;
    const ok = holds !== null && !held(holds);
    if (!ok) await deferJob(deps, r, Date.parse(opts.nowIso));
    return ok;
  };
  for (const r of await query.expired(opts.nowIso, opts.limit))
    if ((await allowed(r)) && (await abandon(deps, r))) t.abandoned++;
  for (const r of await query.filesLeft(opts.nowIso, opts.limit))
    if ((await allowed(r)) && (await deleteLeftFile(deps, r))) t.filesDeleted++;
  for (const r of await query.stuck(opts.stuckAfterIso, opts.nowIso, opts.limit)) {
    const outcome = await resume(deps, r);
    if (outcome === 'resumed') t.resumed++;
    if (outcome === 'failed') t.failed++;
  }
  return t;
}
