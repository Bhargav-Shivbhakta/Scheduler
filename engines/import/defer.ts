import { loadJob, saveJob } from './job';
import type { ImportDeps } from './ports';

const HOUR_MS = 3_600_000;
export const DEFER_MAX_MS = 24 * HOUR_MS;

/** One hour for the first deferral, doubling each time, never more than 24 hours (T-61 (6)). */
export const backoffMs = (deferrals: number): number =>
  Math.min(HOUR_MS * 2 ** Math.min(deferrals, 10), DEFER_MAX_MS);

/** When a job is next worth looking at, given how often it has been deferred. */
export const deferredUntil = (nowMs: number, deferrals: number): string =>
  new Date(nowMs + backoffMs(deferrals)).toISOString();

/**
 * Pushes a held or blocked job out of the sweep queries, so such jobs can never fill a page
 * ahead of work that can be done. A job that has gone is ignored.
 */
// @rule R-IMP-022
export async function deferJob(
  deps: ImportDeps,
  r: { orgId: string; unitId: string; importId: string },
  nowMs: number,
): Promise<void> {
  await deps.runtime
    .transact(async (s) => {
      const job = await loadJob(s, r.orgId, r.unitId, r.importId);
      const n = job.deferrals ?? 0;
      saveJob(
        s,
        r.importId,
        { ...job, deferrals: n + 1, deferredUntil: deferredUntil(nowMs, n) },
        'system',
      );
    })
    .catch(() => undefined);
}
