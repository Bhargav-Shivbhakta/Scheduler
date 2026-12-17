import { applyDueRemovals, sweepImports, systemCtx } from '@scheduler/engine-import';
import type { ImportDeps, JobQuery, SweepResult } from '@scheduler/engine-import';
import type { Ctx } from '@scheduler/engine-identity';

/** Sweep every 6 hours; parked removals are checked once a day, early in the morning (UTC). */
export const IMPORT_SWEEP_SCHEDULE = 'every 6 hours';
export { systemCtx };
export const DUE_REMOVALS_SCHEDULE = 'every day 11:00';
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

/** Parked removals whose term has started, one entry per unit and term. */
export interface DueSource {
  due(todayIso: string, limit: number): Promise<readonly DueTerm[]>;
}

const MAX_BATCHES = 20;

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

/** Finishes parked removals. One failing unit never stops the others; each failure is logged. */
export async function runDueRemovals(
  deps: ImportDeps,
  source: DueSource,
  now: Date,
  log: JobLog = defaultLog,
): Promise<{ removed: number; failed: number }> {
  let removed = 0;
  let failed = 0;
  const seen = new Set<string>();
  for (const d of await source.due(now.toISOString().slice(0, 10), LIMIT)) {
    const key = `${d.orgId}/${d.unitId}/${d.termId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const unitPath = `orgs/${d.orgId}/units/${d.unitId}`;
      removed += await drain(deps, systemCtx(d.orgId, d.unitId), unitPath, d.termId);
    } catch (error) {
      failed++;
      log('due removals failed', {
        unit: `${d.orgId}/${d.unitId}`,
        error: String((error as { code?: unknown }).code ?? 'Error'),
      });
    }
  }
  return { removed, failed };
}
