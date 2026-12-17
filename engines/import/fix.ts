import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { checkEmail } from './email';
import { invalid } from './errors';
import { loadChunk, loadJob, requireStatus, saveJob } from './job';
import { COURSE_CHUNK, ROSTER_CHUNK } from './limits';
import { orgPath, personPath, requireId, rowsPath } from './paths';
import type { ImportDeps, ImportScope } from './ports';
import { applyMapping } from './fix-map';
import { audit } from './trail';
import { parseUnitPath } from './unit-path';
import type { CourseRow, FixType, Issue, JobDoc, RosterPerson, Staged } from './types';

export interface FixInput {
  readonly unitPath: string;
  readonly importId: string;
  readonly issueId: string;
  readonly fix: { readonly type: FixType; readonly [k: string]: unknown };
}

const SOLVES: Record<string, readonly string[]> = {
  assign_instructor: ['INSTRUCTOR_UNMATCHED', 'NO_INSTRUCTOR', 'EMAIL_DOMAIN'],
  mark_no_events: ['NO_INSTRUCTOR', 'LARGE_ONLINE', 'INSTRUCTOR_UNMATCHED'],
  confirm_in_person: ['LARGE_ONLINE'],
};

function markFixed(issues: readonly Issue[], target: Issue, fix: FixType): Issue[] {
  return issues.map((i) => {
    const sameRow = i.at !== null && i.at === target.at;
    const solves =
      fix === 'skip_row' ? sameRow : sameRow && (SOLVES[fix]?.includes(i.code) ?? false);
    const hit = i.id === target.id || (i.status === 'open' && solves);
    return hit
      ? { ...i, status: fix === 'accept' ? ('accepted' as const) : ('fixed' as const) }
      : i;
  });
}

const textOf = (v: unknown, max: number): string => {
  const t = typeof v === 'string' ? v.trim() : '';
  if (t.length < 1 || t.length > max) throw invalid('The fix is not valid.');
  return t;
};

async function editRow(
  s: ImportScope,
  job: JobDoc,
  importId: string,
  at: number,
  change: (row: Staged) => Staged,
): Promise<void> {
  const size = job.kind === 'roster' ? ROSTER_CHUNK : COURSE_CHUNK;
  const index = Math.floor(at / size);
  const rows = await loadChunk(s, job, importId, index);
  const row = rows[at % size];
  if (row === undefined) throw invalid('That row does not exist.');
  const next = rows.map((r, k) => (k === at % size ? change(row) : r));
  s.tx.set(rowsPath(job.orgId, job.unitId, importId, index), {
    orgId: job.orgId,
    unitId: job.unitId,
    index,
    rows: next,
  });
}

async function domainsOf(s: ImportScope, orgId: string): Promise<readonly string[]> {
  const org = await s.tx.get<{ allowedEmailDomains?: string[] }>(orgPath(orgId));
  return org?.allowedEmailDomains ?? [];
}

/** "Choose a person": an active person of this organization stands in for a typed email. */
async function chosen(
  s: ImportScope,
  orgId: string,
  fix: FixInput['fix'],
): Promise<FixInput['fix']> {
  if (fix.type !== 'assign_instructor' || fix['personId'] === undefined) return fix;
  const pid = requireId(fix['personId'], 'person');
  const who = await s.tx.get<{ emailLower: string; displayName: string; status: string }>(
    personPath(orgId, pid),
  );
  if (who === undefined || who.status !== 'active') throw invalid('That person is not available.');
  return { type: fix.type, email: who.emailLower, name: who.displayName };
}

function rowChange(
  s: ImportScope,
  fix: FixInput['fix'],
  domains: readonly string[],
): (r: Staged) => Staged {
  if (fix.type === 'skip_row') return (r) => ({ ...r, skipped: true }) as RosterPerson | CourseRow;
  if (fix.type === 'mark_no_events') return (r) => ({ ...(r as CourseRow), noEvents: true });
  if (fix.type === 'confirm_in_person') {
    const room = textOf(fix['room'], 40);
    return (r) => ({ ...(r as CourseRow), room, online: false, confirmedInPerson: true });
  }
  const email = checkEmail(textOf(fix['email'], 254), domains);
  if (email.result !== 'ok') throw invalid('The email is not on this organization.');
  const name = fix['name'] === undefined ? null : textOf(fix['name'], 120);
  void s;
  return (r) => ({
    ...(r as CourseRow),
    instructorEmail: email.email,
    instructorName: name ?? (r as CourseRow).instructorName,
  });
}

/**
 * One fix for one issue. Unit admins only; only a fix the issue lists is accepted. A fix on a
 * row also settles the other issues of that row it solves; `accept` settles only its own issue.
 */
// @rule R-IMP-002
export async function applyFix(
  ctx: Ctx,
  raw: unknown,
  deps: ImportDeps,
): Promise<{ open: number }> {
  const input = raw as FixInput;
  requireRole(ctx, input?.unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(input.unitPath);
  const importId = requireId(input.importId, 'import');
  if (input.fix?.type === 'map_column')
    return applyMapping(ctx, { orgId, unitId, importId, input }, deps);
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, orgId, unitId, importId);
    requireStatus(job, 'review');
    const issue = job.issues.find((i) => i.id === input.issueId);
    if (issue === undefined || !issue.fixes.includes(input.fix?.type) || issue.status !== 'open')
      throw invalid('That fix is not available.');
    if (input.fix.type !== 'accept' && issue.at !== null)
      await editRow(
        s,
        job,
        importId,
        issue.at,
        rowChange(s, await chosen(s, orgId, input.fix), await domainsOf(s, orgId)),
      );
    const issues = markFixed(job.issues, issue, input.fix.type);
    saveJob(s, importId, { ...job, issues }, ctx.pid);
    await audit(s, orgId, {
      actorId: ctx.pid,
      action: 'import.fixed',
      target: `${input.unitPath}/imports/${importId}`,
      after: { status: input.fix.type },
    });
    return { open: issues.filter((i) => i.status === 'open' && i.severity !== 'info').length };
  });
}
