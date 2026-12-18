import { IMPORT_CATEGORY } from '@scheduler/engine-import';
import { rec, str } from './api-docs';
import { invalid, readInput, startRead } from './api-common';
import type { ApiRuntimes } from './api-common';
import {
  auditRead,
  auditRefused,
  orgInfo,
  parseUnit,
  refusal,
  requireUnitAdmin,
} from './coord-common';

const JOB =
  /^(orgs\/[A-Za-z0-9_-]{1,64}\/units\/[A-Za-z0-9_-]{1,64})\/imports\/([A-Za-z0-9_-]{1,64})$/;

/** Only what Legal allowed (L18-5): codes, rows, column letters and status; never `at`, a name or a cell. */
function issueView(raw: unknown) {
  const i = rec(raw, 'import issue');
  const keys = ['id', 'code', 'severity', 'row', 'column', 'status', 'fixes'] as const;
  return Object.fromEntries(keys.map((k) => [k, i[k] ?? null]));
}

/**
 * Callable `imports.get` (R-API-034): a unit admin's read-only view of one import job: kind, state,
 * term, counts, commit counts, issues, refusal, creation time and the file's destruction record.
 * It never returns a staged row of any job, `fileRef`, header text or a cell value (L18-5). A
 * trial organization is refused (L18-6); a missing job and another unit's job answer the same.
 */
// @rule R-API-034
export async function importsGet(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await startRead(rawToken, rt);
  const input = readInput(data, ['jobPath']);
  const m = typeof input['jobPath'] === 'string' ? JOB.exec(input['jobPath']) : null;
  if (m === null) throw invalid();
  const [jobPath, unitPath, importId] = [m[0], m[1] as string, m[2] as string];
  await requireUnitAdmin(rt, ctx, unitPath, IMPORT_CATEGORY);
  if ((await orgInfo(rt, ctx.orgId)).kind === 'trial') {
    await auditRefused(rt, ctx, unitPath, IMPORT_CATEGORY, 'NOT_AUTHORIZED');
    throw refusal();
  }
  const { orgId } = parseUnit(unitPath);
  const out = await rt.view(async (r) => {
    const raw = await r.get<unknown>(jobPath);
    if (raw === undefined) return undefined;
    const job = rec(raw, 'import');
    const gone = await r.get<unknown>(`orgs/${orgId}/destructionRecords/${importId}-file`);
    const list = Array.isArray(job['issues']) ? (job['issues'] as unknown[]) : [];
    const destroyed = gone === undefined ? null : rec(gone, 'destruction');
    return {
      importId,
      kind: str(job['kind'], 'import'),
      status: str(job['status'], 'import'),
      term: job['term'] ?? null,
      counts: job['counts'] ?? null,
      commit: job['commit'] ?? null,
      issues: list.map(issueView),
      refusal: typeof job['refusal'] === 'string' ? job['refusal'] : null,
      createdAt: str(job['createdAt'], 'import'),
      destruction: destroyed === null ? null : { at: destroyed['at'], reason: destroyed['reason'] },
    };
  });
  if (out === undefined) {
    await auditRefused(rt, ctx, unitPath, IMPORT_CATEGORY, 'NOT_FOUND');
    throw refusal();
  }
  await auditRead(rt, ctx, jobPath, IMPORT_CATEGORY, 'imports.read');
  return out;
}
