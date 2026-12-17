import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { destroyFile } from './destroy';
import { loadJob, requireStatus, saveJob } from './job';
import type { ImportDeps } from './ports';
import { begin } from './start-begin';
import { cleanInput } from './start-input';
import { writeChunks } from './stage';
import type { Counts } from './types';

export type { StartInput } from './start-input';

export interface StartResult {
  readonly importId: string;
  readonly status: 'review' | 'refused' | 'committed';
  readonly refusal: string | null;
  readonly counts: Counts;
  readonly issues: number;
}

/**
 * Unit admins only. Reads the uploaded file, refuses it whole when it has a banned column or
 * value, otherwise stages the checked rows for review. Nothing is live until `commitImport`.
 */
// @rule R-IMP-002
export async function startImport(ctx: Ctx, raw: unknown, deps: ImportDeps): Promise<StartResult> {
  const input = cleanInput(raw);
  requireRole(ctx, input.unitPath, 'unit_admin');
  const r = await deps.runtime.transact((s) => begin(s, ctx, input, deps));
  const at = { orgId: r.orgId, unitId: r.unitId, importId: r.importId };
  if (r.refused !== null) {
    await destroyFile(deps, r.orgId, r.unitId, r.importId, 'refused');
    return {
      importId: r.importId,
      status: 'refused',
      refusal: r.refused,
      counts: r.counts,
      issues: 0,
    };
  }
  if (r.finished === true) {
    await destroyFile(deps, r.orgId, r.unitId, r.importId, 'committed');
    return {
      importId: r.importId,
      status: 'committed',
      refusal: null,
      counts: r.counts,
      issues: 0,
    };
  }
  await writeChunks(deps, at, r.chunks);
  await deps.runtime.transact(async (s) => {
    const job = await loadJob(s, r.orgId, r.unitId, r.importId);
    requireStatus(job, 'staging');
    saveJob(s, r.importId, { ...job, status: 'review' }, ctx.pid);
  });
  return {
    importId: r.importId,
    status: 'review',
    refusal: null,
    counts: r.counts,
    issues: r.issues,
  };
}
