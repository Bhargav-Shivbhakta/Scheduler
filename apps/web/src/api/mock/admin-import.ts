import type { Input } from '../types';
import { ApiError } from '../errors';
import { exactKeys, fail, record, refuseInTrial, requireUnit } from './admin-guard';
import { checkFix, checkStart } from './admin-import-input';
import type { Job } from './admin-state';
import type { MockState } from './state';

const ROWS = 1280;
const PER_CODE = 250;

/** Generated problems: one code with more than 200 so the "first 200" cap shows. */
function makeIssues(kind: string): Job['issues'] {
  const many = Array.from({ length: PER_CODE }, (_, n) => ({
    id: `EMAIL_DOMAIN:${n + 2}:B`,
    code: 'EMAIL_DOMAIN',
    severity: 'review' as const,
    row: n + 2,
    column: 'B',
    status: 'open' as const,
    fixes: ['accept', 'skip_row'],
  }));
  const blocking: Job['issues'][number] = {
    id: 'COLUMN_UNMAPPED:1:D',
    code: 'COLUMN_UNMAPPED',
    severity: 'blocking',
    row: 1,
    column: 'D',
    status: 'open',
    fixes: ['map_column'],
  };
  return kind === 'roster' ? [blocking, ...many] : [blocking];
}

function job(s: MockState, unitId: string, importId: unknown): Job {
  const j = s.admin.jobs.find((x) => x.importId === importId && x.unitId === unitId);
  return j ?? fail('NOT_FOUND');
}

export function uploadUrl(s: MockState, i: Input<'imports.uploadUrl'>) {
  refuseInTrial(s, 'imports.uploadUrl');
  requireUnit(s, i.unitPath, 'imports.uploadUrl');
  if (i.format !== 'csv' && i.format !== 'xlsx') return fail('INVALID_INPUT');
  s.admin.uploads += 1;
  return {
    fileRef: `f${s.admin.uploads}`,
    url: `https://uploads.example.invalid/f${s.admin.uploads}`,
    maxBytes: 5 * 1024 * 1024,
    contentType: i.format === 'csv' ? 'text/csv' : 'application/vnd.ms-excel',
  };
}

/** A file that holds details the app never stores: refused, nothing kept, no job started. */
function refused(s: MockState) {
  record(s, 'imports.start', 'refused');
  const counts = { rows: 0, staged: 0 };
  return {
    importId: '',
    status: 'refused' as const,
    refusal: 'grades' as const,
    counts,
    issues: 0,
  };
}

export function start(s: MockState, i: Input<'imports.start'>, now: number) {
  refuseInTrial(s, 'imports.start');
  const unitId = requireUnit(s, i.unitPath, 'imports.start');
  checkStart(i);
  if (s.admin.refusedFile) return refused(s);
  const busy = s.admin.jobs.find(
    (j) => j.unitId === unitId && j.kind === i.kind && j.status !== 'committed',
  );
  if (busy !== undefined) throw new ApiError('IMPORT_IN_PROGRESS', { startedAt: busy.startedAt });
  const n = s.admin.jobs.length + 1;
  const roster = i.kind === 'roster';
  const j: Job = {
    importId: `i${n}`,
    unitId,
    kind: i.kind,
    startedAt: new Date(now).toISOString(),
    status: 'review',
    done: 0,
    total: ROWS,
    issues: makeIssues(i.kind),
    removals: roster ? 25 : 0,
    additions: roster ? 30 : 0,
    polls: 0,
  };
  s.admin.jobs.push(j);
  record(s, 'imports.start', i.kind);
  return {
    importId: j.importId,
    status: 'review' as const,
    refusal: null,
    counts: { rows: ROWS, staged: ROWS - 10, people: j.additions },
    issues: j.issues.length,
  };
}

const open = (j: Job) =>
  j.issues.filter((x) => x.status === 'open' && x.severity === 'blocking').length;

export function issues(s: MockState, i: Input<'imports.issues'>) {
  refuseInTrial(s, 'imports.issues');
  const j = job(s, requireUnit(s, i.unitPath, 'imports.issues'), i.importId);
  return {
    status: j.status,
    counts: { rows: ROWS, staged: ROWS - 10, people: j.additions },
    issues: j.issues,
    open: open(j),
    removals: j.removals,
  };
}

export function fix(s: MockState, i: Input<'imports.fix'>) {
  refuseInTrial(s, 'imports.fix');
  const j = job(s, requireUnit(s, i.unitPath, 'imports.fix'), i.importId);
  const it = j.issues.find((x) => x.id === i.issueId);
  if (it === undefined) return fail('NOT_FOUND');
  checkFix(i.fix, j.kind);
  if (!it.fixes.includes(i.fix.type) || it.status !== 'open') return fail('INVALID_INPUT');
  it.status = i.fix.type === 'accept' ? 'accepted' : 'fixed';
  record(s, 'imports.fix', j.kind);
  return { open: open(j) };
}

export function previewHosts(s: MockState, i: Input<'imports.previewHosts'>) {
  refuseInTrial(s, 'imports.previewHosts');
  job(s, requireUnit(s, i.unitPath, 'imports.previewHosts'), i.importId);
  return {
    hosts: [
      { email: 'host.one@example.edu', name: null, sections: 3 },
      { email: null, name: 'Host Two', sections: 1 },
    ],
    nextCursor: null,
  };
}

export function previewRemovals(s: MockState, i: Input<'imports.previewRemovals'>) {
  refuseInTrial(s, 'imports.previewRemovals');
  const j = job(s, requireUnit(s, i.unitPath, 'imports.previewRemovals'), i.importId);
  const people = Array.from({ length: Math.min(j.removals, 10) }, (_, n) => ({
    personId: `p-rm${n}`,
    displayName: `Removed Person ${n + 1}`,
  }));
  s.admin.disclosures.push(`imports.previewRemovals:${j.unitId}`);
  return { count: j.removals, needsSecondConfirmation: j.removals > 20, people, nextCursor: null };
}

/** Commit checks in the engine's order; with `slowCommit` the job saves in steps (IM-10, IM-11). */
export function commit(s: MockState, i: Input<'imports.commit'>) {
  refuseInTrial(s, 'imports.commit');
  const j = job(s, requireUnit(s, i.unitPath, 'imports.commit'), i.importId);
  if (j.status === 'committing' || j.status === 'committed') return { status: j.status };
  if (open(j) > 0) return fail('OPEN_ISSUES');
  if (j.kind === 'roster') {
    if (i.attestStudentEmployees !== true) return fail('ATTESTATION_REQUIRED');
    if (j.removals > 0 && i.confirmRemovals !== j.removals) return fail('REMOVALS_NOT_CONFIRMED');
    if (j.removals > 20 && i.confirmRemovalsAgain !== true)
      return fail('SECOND_CONFIRMATION_REQUIRED');
    if (j.additions > 20 && i.confirmAdditions !== j.additions)
      return fail('ADDITIONS_NOT_CONFIRMED');
  }
  j.status = s.admin.slowCommit ? 'committing' : 'committed';
  j.done = s.admin.slowCommit ? 412 : j.total;
  record(s, 'imports.commit', j.kind);
  return { status: j.status };
}

export function get(s: MockState, i: Input<'imports.get'>) {
  exactKeys(i, ['jobPath']);
  // The server's order: the path's shape, the caller's role in that unit, the trial refusal, then the job.
  const m = /^(orgs\/[\w-]+\/units\/([\w-]+))\/imports\/([\w-]+)$/.exec(String(i.jobPath));
  if (m === null) return fail('INVALID_INPUT');
  const unitId = requireUnit(s, m[1], 'imports.get');
  refuseInTrial(s, 'imports.get');
  const j = s.admin.jobs.find((x) => x.importId === m[3] && x.unitId === unitId);
  // A missing job answers like a job of another unit: NOT_AUTHORIZED (T2-018).
  if (j === undefined) {
    s.admin.audit.push('refused:imports.get');
    return fail('NOT_AUTHORIZED');
  }
  if (j.status === 'committing') {
    j.polls += 1;
    if (j.polls >= 2) Object.assign(j, { status: 'committed', done: j.total });
  }
  const stats = { added: 0, changed: 0, unchanged: 0, removed: 0, skipped: 0, unmatched: 0 };
  const started = j.status !== 'review';
  return {
    importId: j.importId,
    kind: j.kind,
    status: j.status as 'review',
    term: { name: 'Spring 2027', startsOn: '2027-01-19', endsOn: '2027-05-14' },
    counts: { rows: j.total, staged: j.total },
    commit: started ? { next: 0, ...stats, changed: j.done } : null,
    issues: j.issues.map(({ id, code, severity, row, column, status, fixes }) => ({
      id,
      code,
      severity,
      row,
      column,
      status,
      fixes,
    })),
    refusal: null,
    createdAt: j.startedAt,
    destruction: null,
  };
}

export function reinstate(s: MockState, i: Input<'imports.reinstate'>) {
  refuseInTrial(s, 'imports.reinstate');
  const unitId = requireUnit(s, i.unitPath, 'imports.reinstate');
  const m = s.admin.members.find((x) => x.unitId === unitId && x.personId === i.personId);
  if (m === undefined || m.active || m.removedInTerm !== i.termId) return fail('NOT_FOUND');
  Object.assign(m, { active: true, removedInTerm: undefined, version: m.version + 1 });
  record(s, 'imports.reinstate', i.personId);
  return { slotsRestored: false as const };
}
