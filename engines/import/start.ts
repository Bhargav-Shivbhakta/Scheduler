import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { analyzeBytes } from './run-analysis';
import type { Outcome } from './run-analysis';
import { destroyFile } from './destroy';
import { loadJob, requireStatus, saveJob } from './job';
import { requireFileRef } from './paths';
import type { ImportDeps } from './ports';
import { prepare, record } from './start-begin';
import { cleanInput } from './start-input';
import type { CleanStart } from './start-input';
import { writeChunks } from './stage';
import type { Counts } from './types';
import { parseUnitPath } from './unit-path';
import { discardUploads, readHosts, readUpload } from './uploads';

export type { StartInput } from './start-input';

export interface StartResult {
  readonly importId: string;
  readonly status: 'review' | 'refused';
  readonly refusal: string | null;
  readonly counts: Counts;
  readonly issues: number;
}

/** The upload paths in a raw request that belong to this unit, so an error can delete them. */
function uploadsOf(raw: unknown, orgId: string, unitId: string): string[] {
  const r = raw as Record<string, unknown>;
  const refs: string[] = [];
  for (const key of ['fileRef', 'hostsFileRef']) {
    try {
      refs.push(requireFileRef(r[key], orgId, unitId));
    } catch {
      continue;
    }
  }
  return refs;
}

/** Reads and checks the files outside any transaction; the faculty file never outlives the call. */
async function analyze(deps: ImportDeps, input: CleanStart): Promise<Outcome> {
  const pre = await deps.runtime.transact((s) => prepare(s, input));
  const where = { orgId: pre.orgId, unitId: pre.unitId };
  const hosts = await readHosts(deps, input.hostsFileRef, pre.domains);
  if (input.hostsFileRef !== undefined)
    await discardUploads(deps, where, [input.hostsFileRef], 'matched');
  if (hosts.refused !== null) return { refused: hosts.refused };
  const bytes = await readUpload(deps, input.fileRef);
  return analyzeBytes(input.kind, bytes, input.mapping, {
    orgId: pre.orgId,
    domains: pre.domains,
    facultyEmails: hosts.emails,
  });
}

/**
 * Unit admins only. Reads the uploaded file (and the faculty file, if any) outside the
 * transaction, refuses it whole when it has a banned column or value, otherwise stages the
 * checked rows for review. Every error deletes the uploads (L-1). Nothing is live until
 * `commitImport`.
 */
// @rule R-IMP-002
export async function startImport(ctx: Ctx, raw: unknown, deps: ImportDeps): Promise<StartResult> {
  const unitPath = (raw as { unitPath?: unknown } | null)?.unitPath;
  requireRole(ctx, unitPath as string, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  try {
    return await run(ctx, cleanInput(raw), deps);
  } catch (error) {
    await discardUploads(deps, { orgId, unitId }, uploadsOf(raw, orgId, unitId), 'error');
    throw error;
  }
}

async function run(ctx: Ctx, input: CleanStart, deps: ImportDeps): Promise<StartResult> {
  const out = await analyze(deps, input);
  const r = await deps.runtime.transact((s) => record(s, ctx, input, out));
  const at = { orgId: r.orgId, unitId: r.unitId, importId: r.importId };
  if (r.refused !== null) {
    await destroyFile(deps, r.orgId, r.unitId, r.importId, 'refused');
    const refused = { importId: r.importId, status: 'refused' as const, refusal: r.refused };
    return { ...refused, counts: r.counts, issues: 0 };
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
