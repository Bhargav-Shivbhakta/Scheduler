import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { loadChunk, loadJob } from './job';
import { COURSE_CHUNK } from './limits';
import { requireId } from './paths';
import type { ImportDeps } from './ports';
import { parseUnitPath } from './unit-path';
import type { CourseRow, Counts, ImportKind, Issue, JobStatus } from './types';

export interface IssueView extends Issue {
  /** The instructor's name as written in the file (never the ID), for an unmatched instructor. */
  readonly instructorName?: string | null;
}

export interface IssueList {
  readonly status: JobStatus;
  readonly kind: ImportKind;
  readonly counts: Counts;
  readonly issues: readonly IssueView[];
  /** Open issues that still stop the commit. */
  readonly open: number;
  /** People who would lose the worker role on commit (shown before the admin confirms). */
  readonly removals: number;
}

/**
 * Every issue of an import with its code, row, column letters and the fixes on offer. Unit
 * admins only. A cell value never appears; an unmatched instructor shows the name from the file.
 */
// @rule R-IMP-002
export async function listIssues(
  ctx: Ctx,
  unitPath: unknown,
  importId: unknown,
  deps: ImportDeps,
): Promise<IssueList> {
  requireRole(ctx, unitPath as string, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const id = requireId(importId, 'import');
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, orgId, unitId, id);
    const views: IssueView[] = [];
    for (const issue of job.issues) {
      if (issue.code !== 'INSTRUCTOR_UNMATCHED' || issue.at === null || job.kind === 'roster') {
        views.push(issue);
        continue;
      }
      const rows = await loadChunk(s, job, id, Math.floor(issue.at / COURSE_CHUNK));
      const row = rows[issue.at % COURSE_CHUNK] as CourseRow | undefined;
      views.push({ ...issue, instructorName: row?.instructorName ?? null });
    }
    const open = job.issues.filter((i) => i.status === 'open' && i.severity !== 'info').length;
    return {
      status: job.status,
      kind: job.kind,
      counts: job.counts,
      issues: views,
      open,
      removals: job.removalKeys.length,
    };
  });
}
