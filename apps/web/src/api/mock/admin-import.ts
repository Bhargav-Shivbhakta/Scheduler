import type { Input } from '../types';
import { ApiError } from '../errors';
import { fail, record, refuseInTrial, requireUnit } from './admin-guard';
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

const KINDS = ['schedule', 'enrollment', 'roster'];
const COURSE = [
  'subject',
  'catalog',
  'classNbr',
  'section',
  'component',
  'facultyId',
  'instructorEmail',
  'instructorName',
  'pattern',
  'timeStart',
  'timeEnd',
  'room',
  'enrollment',
  'mode',
];
const FIELDS: Readonly<Record<string, readonly string[]>> = {
  schedule: COURSE,
  enrollment: COURSE,
  roster: ['displayName', 'email', 'classNbr', 'section', 'pattern', 'timeStart', 'timeEnd'],
};

/** The server's checks on a start, in its order: kind, term, files, then each column choice (`start-input.ts`). */
function checkStart(i: Input<'imports.start'>): void {
  if (typeof i.unitPath !== 'string') fail('INVALID_INPUT');
  if (!KINDS.includes(i.kind) || typeof i.fileRef !== 'string') fail('INVALID_INPUT');
  if (typeof i.termId !== 'string' || i.termId === '') fail('INVALID_INPUT');
  if (i.hostsFileRef !== undefined && (i.kind === 'roster' || typeof i.hostsFileRef !== 'string'))
    fail('INVALID_INPUT');
  if (i.mapping === undefined) return;
  if (typeof i.mapping !== 'object' || i.mapping === null) return fail('INVALID_INPUT');
  const entries = Object.entries(i.mapping);
  const valid = FIELDS[i.kind] ?? [];
  if (entries.length > 80) fail('INVALID_INPUT');
  for (const [letters, field] of entries)
    if (!/^[A-Z]{1,3}$/.test(letters) || !valid.includes(field)) fail('INVALID_INPUT');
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
    maxBytes: 5_000_000,
    contentType: i.format === 'csv' ? 'text/csv' : 'application/vnd.ms-excel',
  };
}

export function start(s: MockState, i: Input<'imports.start'>, now: number) {
  refuseInTrial(s, 'imports.start');
  const unitId = requireUnit(s, i.unitPath, 'imports.start');
  checkStart(i);
  if (s.admin.refusedFile) {
    record(s, 'imports.start', 'refused');
    return {
      importId: '',
      status: 'refused' as const,
      refusal: 'grades' as const,
      counts: { rows: 0, staged: 0 },
      issues: 0,
    };
  }
  const busy = s.admin.jobs.find(
    (j) => j.unitId === unitId && j.kind === i.kind && j.status !== 'committed',
  );
  if (busy !== undefined) throw new ApiError('IMPORT_IN_PROGRESS', { startedAt: busy.startedAt });
  const n = s.admin.jobs.length + 1;
  const j: Job = {
    importId: `i${n}`,
    unitId,
    kind: i.kind,
    startedAt: new Date(now).toISOString(),
    status: 'review',
    done: 0,
    total: ROWS,
    issues: makeIssues(i.kind),
    removals: i.kind === 'roster' ? 25 : 0,
    additions: i.kind === 'roster' ? 30 : 0,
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

const SIMPLE_FIXES = ['mark_no_events', 'confirm_in_person', 'skip_row', 'accept'];

/** The fix object the server takes: a type, and for two types what they need (`fix.ts`). */
function checkFix(f: Input<'imports.fix'>['fix'], kind: string): void {
  if (typeof f !== 'object' || f === null) return fail('INVALID_INPUT');
  const type: string = f.type;
  if (f.type === 'map_column') {
    const ok = /^[A-Z]{1,3}$/.test(f.column) && (FIELDS[kind] ?? []).includes(f.field);
    if (!ok) fail('INVALID_INPUT');
  } else if (f.type === 'assign_instructor') {
    if (typeof f.email !== 'string' || !f.email.includes('@')) fail('INVALID_INPUT');
  } else if (!SIMPLE_FIXES.includes(type)) fail('INVALID_INPUT');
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
  refuseInTrial(s, 'imports.get');
  const j = s.admin.jobs.find((x) => i.jobPath.endsWith(`/imports/${x.importId}`));
  if (j === undefined) return fail('NOT_FOUND');
  requireUnit(s, `orgs/o1/units/${j.unitId}`, 'imports.get');
  if (j.status === 'committing') {
    j.polls += 1;
    if (j.polls >= 2) Object.assign(j, { status: 'committed', done: j.total });
  }
  return {
    importId: j.importId,
    status: j.status as 'review',
    done: j.done,
    total: j.total,
    startedAt: j.startedAt,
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
