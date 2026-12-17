import type { Ctx } from '../identity';
import { cleanMapping } from './start-input';
import { invalid } from './errors';
import { loadJob, requireStatus, saveJob } from './job';
import { orgPath } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import { planRemovals } from './removal-plan';
import { analyzeBytes } from './run-analysis';
import { chunkRows, writeChunks } from './stage';
import { audit } from './trail';
import type { JobDoc } from './types';

interface MapAt {
  orgId: string;
  unitId: string;
  importId: string;
  input: { fix: Record<string, unknown>; issueId: string };
}

async function rebuild(ctx: Ctx, at: MapAt, deps: ImportDeps, s: ImportScope) {
  const { orgId, unitId, importId } = at;
  const job = await loadJob(s, orgId, unitId, importId);
  requireStatus(job, 'review');
  const issue = job.issues.find((i) => i.id === at.input.issueId);
  if (issue === undefined || !issue.fixes.includes('map_column') || job.fileRef === null)
    throw invalid('That fix is not available.');
  const column = typeof at.input.fix['column'] === 'string' ? at.input.fix['column'] : '';
  const mapping = cleanMapping(job.kind, { ...job.mapping, [column]: at.input.fix['field'] });
  const org = await s.tx.get<{ allowedEmailDomains?: string[] }>(orgPath(orgId));
  const ctx2 = { orgId, domains: org?.allowedEmailDomains ?? [], directory: deps.directory };
  const out = await analyzeBytes(job.kind, await deps.files.read(job.fileRef), mapping, ctx2);
  if (out.refused !== null) throw invalid('The file cannot be read with that column.');
  const chunks = chunkRows(job.kind, out.staged);
  const termId = job.termId;
  const plan =
    job.kind === 'roster'
      ? await planRemovals(s, { orgId, unitId, termId }, out.staged)
      : { keys: [], previous: 0 };
  const counts = { ...job.counts, staged: out.staged.length, merged: out.merged };
  const next: JobDoc = {
    ...job,
    status: 'staging',
    mapping,
    chunks: chunks.length,
    issues: out.issues,
    removalKeys: plan.keys,
    previousRoster: plan.previous,
    counts,
  };
  saveJob(s, importId, next, ctx.pid);
  const target = `orgs/${orgId}/units/${unitId}/imports/${importId}`;
  await audit(s, orgId, {
    actorId: ctx.pid,
    action: 'import.fixed',
    target,
    after: { status: 'map_column' },
  });
  return { chunks, open: out.issues.filter((i) => i.severity !== 'info').length };
}

/**
 * The column-mapping fix: re-reads the stored file with the admin's mapping and replaces the
 * staged rows and the issues (R-IMP-001). Earlier fixes on rows are reset, because the rows
 * themselves are rebuilt.
 */
// @rule R-IMP-001
export async function applyMapping(
  ctx: Ctx,
  at: MapAt,
  deps: ImportDeps,
): Promise<{ open: number }> {
  const staged = await deps.runtime.transact((s) => rebuild(ctx, at, deps, s));
  await writeChunks(deps, at, staged.chunks);
  await deps.runtime.transact(async (s) => {
    const job = await loadJob(s, at.orgId, at.unitId, at.importId);
    requireStatus(job, 'staging');
    saveJob(s, at.importId, { ...job, status: 'review' }, ctx.pid);
  });
  return { open: staged.open };
}
