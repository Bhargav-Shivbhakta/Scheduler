import {
  applyDueRemovals,
  clearRemovalFailures,
  recordRemovalFailure,
  removalsBlocked,
  sweepImports,
  syncObjectHolds,
  systemCtx,
} from '@scheduler/engine-import';
import type { HoldSyncResult, ImportDeps, JobQuery, SweepResult } from '@scheduler/engine-import';
import type { Ctx } from '@scheduler/engine-identity';

/** Sweep every 6 hours; parked removals are checked once a day, early in the morning (UTC). */
export const IMPORT_SWEEP_SCHEDULE = 'every 6 hours';
export { systemCtx };
export const DUE_REMOVALS_SCHEDULE = 'every day 11:00';
/** Temporary holds on raw files follow the legal holds, hour by hour (T-61). */
export const HOLD_SYNC_SCHEDULE = 'every 1 hours';
const LIMIT = 200;
const STUCK_AFTER_MS = 60 * 60 * 1000;

export type JobLog = (message: string, detail: Record<string, string>) => void;
const defaultLog: JobLog = (message, detail) => console.error(message, detail);

/**
 * Deletes abandoned imports and left-over files, resumes stuck commits, and skips units whose
 * holds can't be read. A commit given up on is an ops alert: it is logged as an error (T-54 (7)).
 */
export async function runImportSweep(
  deps: ImportDeps,
  query: JobQuery,
  now: Date,
  log: JobLog = defaultLog,
): Promise<SweepResult> {
  const result = await sweepImports(deps, query, {
    nowIso: now.toISOString(),
    limit: LIMIT,
    stuckAfterIso: new Date(now.getTime() - STUCK_AFTER_MS).toISOString(),
  });
  if (result.failed > 0) log('ALERT import commit failed', { failed: String(result.failed) });
  if (result.unreadable > 0) log('import holds unreadable', { jobs: String(result.unreadable) });
  return result;
}

export interface DueTerm {
  readonly orgId: string;
  readonly unitId: string;
  readonly termId: string;
}

export interface DuePage {
  readonly terms: readonly DueTerm[];
  /** Pass as `after` for the next page; null when this was the last one. */
  readonly next: string | null;
}

/** Parked removals whose term has started, a page at a time (the store query, filtered by date). */
export interface DueSource {
  due(todayIso: string, limit: number, after: string | null): Promise<DuePage>;
}

const MAX_BATCHES = 20;
const MAX_PAGES = 50;

/** One batch per call; keep going while a batch removes someone (bounded). */
async function drain(deps: ImportDeps, ctx: Ctx, unitPath: string, termId: string) {
  let total = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const n = await applyDueRemovals(ctx, unitPath, termId, deps);
    total += n;
    if (n === 0) break;
  }
  return total;
}

export interface DueResult {
  readonly removed: number;
  readonly failed: number;
  /** Units skipped because they were blocked, or blocked by this run. */
  readonly blocked: number;
}

/**
 * Finishes parked removals, one unit and term at a time. A unit that fails is logged and
 * counted; after 3 failed runs in a row it is blocked and ops are alerted, and later runs skip
 * it, so it can neither stop nor starve the other units (T-61 (6)).
 */
export async function runDueRemovals(
  deps: ImportDeps,
  source: DueSource,
  now: Date,
  log: JobLog = defaultLog,
): Promise<DueResult> {
  const out = { removed: 0, failed: 0, blocked: 0 };
  const seen = new Set<string>();
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const got: DuePage = await source.due(now.toISOString().slice(0, 10), LIMIT, after);
    for (const d of got.terms) {
      const key = `${d.orgId}/${d.unitId}/${d.termId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      await dueOne(deps, d, out, log);
    }
    after = got.next;
    if (after === null) break;
  }
  return out;
}

async function dueOne(
  deps: ImportDeps,
  d: DueTerm,
  out: { removed: number; failed: number; blocked: number },
  log: JobLog,
): Promise<void> {
  const unit = `${d.orgId}/${d.unitId}`;
  try {
    if (await removalsBlocked(deps, d)) {
      out.blocked++;
      return;
    }
    const unitPath = `orgs/${d.orgId}/units/${d.unitId}`;
    out.removed += await drain(deps, systemCtx(d.orgId, d.unitId), unitPath, d.termId);
    await clearRemovalFailures(deps, d);
  } catch (error) {
    out.failed++;
    const code = String((error as { code?: unknown }).code ?? 'Error');
    const nowBlocked = await recordRemovalFailure(deps, d).catch(() => false);
    if (nowBlocked) out.blocked++;
    log(nowBlocked ? 'ALERT import removals blocked' : 'due removals failed', {
      unit,
      error: code,
    });
  }
}

/** Applies and releases temporary holds on import files; a failure is an ops alert, never silent. */
export async function runHoldSync(
  deps: ImportDeps,
  now: Date,
  log: JobLog = defaultLog,
): Promise<HoldSyncResult | undefined> {
  try {
    return await syncObjectHolds(deps, now.toISOString());
  } catch (error) {
    log('ALERT import hold sync failed', { error: error instanceof Error ? error.message : 'x' });
    return undefined;
  }
}
