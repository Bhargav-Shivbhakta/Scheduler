import { purgeStaging } from './commit-final';
import { destroyFile } from './destroy';
import type { DestroyReason } from './destroy';
import { loadJob, saveJob } from './job';
import { IMPORT_CATEGORY } from './limits';
import type { ImportDeps } from './ports';
import type { JobStatus } from './types';

export interface JobRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly importId: string;
}

/** The store queries the scheduled job needs (implemented by the platform adapter). */
export interface JobQuery {
  /** Jobs not yet committed whose `expiresAt` has passed. */
  expired(nowIso: string, limit: number): Promise<readonly JobRef[]>;
  /** Finished jobs (committed, refused, abandoned) whose raw file is still recorded. */
  filesLeft(limit: number): Promise<readonly JobRef[]>;
  /** Jobs left `committing` since before `olderThanIso`: an admin must call commit again. */
  stuck(olderThanIso: string, limit: number): Promise<readonly JobRef[]>;
}

/** A hold on the `imports` category (for a unit's imports, when it names the unit). */
export interface ImportHold {
  readonly category?: string;
  readonly subjectId?: string;
}

export interface SweepResult {
  readonly abandoned: number;
  readonly held: number;
  /** Jobs left alone because their organization's legal holds could not be read. */
  readonly unreadable: number;
  readonly filesDeleted: number;
  readonly stuck: number;
}

/** A hold on `imports`, or on every category, defers deletion (a subject-only hold does not). */
const held = (holds: readonly ImportHold[]): boolean =>
  holds.some(
    (h) =>
      (h.category === undefined || h.category === IMPORT_CATEGORY) && h.subjectId === undefined,
  );

const REASON: Partial<Record<JobStatus, DestroyReason>> = {
  committed: 'committed',
  refused: 'refused',
  abandoned: 'abandoned',
};

const FINISHED: readonly JobStatus[] = ['committed', 'abandoned', 'refused', 'committing'];

async function abandon(deps: ImportDeps, r: JobRef): Promise<boolean> {
  const ok = await deps.runtime.transact(async (s) => {
    const job = await loadJob(s, r.orgId, r.unitId, r.importId);
    if (FINISHED.includes(job.status)) return false;
    saveJob(s, r.importId, { ...job, status: 'abandoned' }, 'system');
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
  return true;
}

export interface SweepOptions {
  readonly nowIso: string;
  /** The organization's legal holds; a failure means "unknown" and the organization is skipped. */
  readonly holds: (orgId: string) => Promise<readonly ImportHold[]>;
  readonly limit: number;
  readonly stuckAfterIso: string;
}

/**
 * Abandoned imports (and their staged rows and raw file) are deleted after 7 days unless a legal
 * hold applies; finished jobs whose file is still there get it deleted; stuck commits are only
 * counted, because finishing one needs an admin (I9-5).
 */
export async function sweepImports(
  deps: ImportDeps,
  query: JobQuery,
  opts: SweepOptions,
): Promise<SweepResult> {
  const tally = { abandoned: 0, held: 0, unreadable: 0, filesDeleted: 0 };
  const known = new Map<string, Promise<readonly ImportHold[] | null>>();
  const holdsOf = (orgId: string) => {
    if (!known.has(orgId))
      known.set(
        orgId,
        opts.holds(orgId).catch(() => null),
      );
    return known.get(orgId) as Promise<readonly ImportHold[] | null>;
  };
  /** True when the job may be touched: its organization's holds were read and none applies. */
  const allowed = async (r: JobRef): Promise<boolean> => {
    const holds = await holdsOf(r.orgId);
    if (holds === null) tally.unreadable++;
    else if (held(holds)) tally.held++;
    return holds !== null && !held(holds);
  };
  for (const r of await query.expired(opts.nowIso, opts.limit))
    if ((await allowed(r)) && (await abandon(deps, r))) tally.abandoned++;
  for (const r of await query.filesLeft(opts.limit))
    if ((await allowed(r)) && (await deleteLeftFile(deps, r))) tally.filesDeleted++;
  const stuck = (await query.stuck(opts.stuckAfterIso, opts.limit)).length;
  return { ...tally, stuck };
}
