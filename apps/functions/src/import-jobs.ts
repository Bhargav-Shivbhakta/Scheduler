import { applyDueRemovals, sweepImports } from '@scheduler/engine-import';
import type { ImportDeps, ImportHold, JobQuery, SweepResult } from '@scheduler/engine-import';
import type { Ctx } from '@scheduler/engine-identity';

/** Sweep every 6 hours; parked removals are checked once a day, early in the morning (UTC). */
export const IMPORT_SWEEP_SCHEDULE = 'every 6 hours';
export const DUE_REMOVALS_SCHEDULE = 'every day 11:00';
const LIMIT = 200;
const STUCK_AFTER_MS = 60 * 60 * 1000;

/** The scheduled jobs act as the system: a unit admin of exactly the unit they work on. */
export const systemCtx = (orgId: string, unitId: string): Ctx => ({
  orgId,
  pid: 'system',
  oa: false,
  units: { [unitId]: ['unit_admin'] },
});

/** Deletes abandoned imports and left-over files, skipping organizations whose holds can't be read. */
export function runImportSweep(
  deps: ImportDeps,
  query: JobQuery,
  holds: (orgId: string) => Promise<readonly ImportHold[]>,
  now: Date,
): Promise<SweepResult> {
  return sweepImports(deps, query, {
    nowIso: now.toISOString(),
    holds,
    limit: LIMIT,
    stuckAfterIso: new Date(now.getTime() - STUCK_AFTER_MS).toISOString(),
  });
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

export type JobLog = (message: string, detail: Record<string, string>) => void;
const defaultLog: JobLog = (message, detail) => console.error(message, detail);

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
