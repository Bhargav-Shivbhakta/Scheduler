import type { Ctx } from '../identity';
import { cleanMapping } from './start-input';
import { ImportError, invalid } from './errors';
import { loadJob, requireStatus, saveJob } from './job';
import { orgPath, requireFileRef } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import { planRemovals } from './removal-plan';
import { analyzeBytes } from './run-analysis';
import type { Outcome } from './run-analysis';
import { chunkRows, writeChunks } from './stage';
import { audit } from './trail';
import type { JobDoc, Mapping } from './types';
import { discardUploads, readHosts, readUpload } from './uploads';
import type { DiscardReason } from './uploads';

interface MapAt {
  orgId: string;
  unitId: string;
  importId: string;
  input: { fix: Record<string, unknown>; issueId: string };
}

interface Plan {
  readonly job: JobDoc;
  readonly mapping: Mapping;
  readonly domains: readonly string[];
}

/** Checks the fix against the stored job; no file is read here. */
async function plan(at: MapAt, s: ImportScope): Promise<Plan> {
  const job = await loadJob(s, at.orgId, at.unitId, at.importId);
  requireStatus(job, 'review');
  const issue = job.issues.find((i) => i.id === at.input.issueId);
  if (issue === undefined || !issue.fixes.includes('map_column') || job.fileRef === null)
    throw invalid('That fix is not available.');
  const column = typeof at.input.fix['column'] === 'string' ? at.input.fix['column'] : '';
  const mapping = cleanMapping(job.kind, { ...job.mapping, [column]: at.input.fix['field'] });
  const org = await s.tx.get<{ allowedEmailDomains?: string[] }>(orgPath(at.orgId));
  return { job, mapping, domains: org?.allowedEmailDomains ?? [] };
}

/** Reads the stored file (and a new faculty file, if the admin sends one) outside any transaction. */
async function reread(at: MapAt, p: Plan, deps: ImportDeps) {
  const ref = at.input.fix['hostsFileRef'];
  const hostsRef = ref === undefined ? undefined : requireFileRef(ref, at.orgId, at.unitId);
  let reason: DiscardReason = 'error';
  try {
    const hosts = await readHosts(deps, hostsRef, p.domains);
    reason = hosts.refused === null ? 'matched' : 'refused';
    if (hosts.refused !== null) throw invalid('The faculty file cannot be used.');
    const bytes = await readUpload(deps, p.job.fileRef as string);
    const facultyEmails = hosts.emails;
    return await analyzeBytes(p.job.kind, bytes, p.mapping, {
      orgId: at.orgId,
      domains: p.domains,
      facultyEmails,
    });
  } finally {
    if (hostsRef !== undefined) await discardUploads(deps, at, [hostsRef], reason);
  }
}

async function rebuild(ctx: Ctx, at: MapAt, p: Plan, out: Outcome, s: ImportScope) {
  const { orgId, unitId, importId } = at;
  const job = await loadJob(s, orgId, unitId, importId);
  if (job.updatedAt !== p.job.updatedAt || job.status !== 'review')
    throw new ImportError('WRONG_STATE', 'This import changed while it was being read.');
  if (out.refused !== null) throw invalid('The file cannot be read with that column.');
  const chunks = chunkRows(job.kind, out.staged);
  const termId = job.termId;
  const plan =
    job.kind === 'roster'
      ? await planRemovals(s, { orgId, unitId, termId }, out.staged)
      : { keys: [], previous: 0, added: 0 };
  const counts = { ...job.counts, staged: out.staged.length, merged: out.merged };
  const next: JobDoc = {
    ...job,
    status: 'staging',
    mapping: p.mapping,
    chunks: chunks.length,
    issues: out.issues,
    removalKeys: plan.keys,
    previousRoster: plan.previous,
    additions: plan.added,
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
  const p = await deps.runtime.transact((s) => plan(at, s));
  const out = await reread(at, p, deps);
  const staged = await deps.runtime.transact((s) => rebuild(ctx, at, p, out, s));
  await writeChunks(deps, at, staged.chunks);
  await deps.runtime.transact(async (s) => {
    const job = await loadJob(s, at.orgId, at.unitId, at.importId);
    requireStatus(job, 'staging');
    saveJob(s, at.importId, { ...job, status: 'review' }, ctx.pid);
  });
  return { open: staged.open };
}
