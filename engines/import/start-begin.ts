import type { Ctx } from '../identity';
import { audit } from './trail';
import type { CleanStart } from './start-input';
import { ABANDON_DAYS } from './limits';
import { jobPath, requireFileRef, termPath } from './paths';
import { loadTerm, requireGradingDefault, requireOrg } from './preflight';
import type { TermInput } from './preflight';
import type { ImportScope } from './ports';
import { planRemovals } from './removal-plan';
import type { Outcome } from './run-analysis';
import { chunkRows } from './stage';
import { EMPTY } from './start-types';
import type { Begun } from './start-types';
import { parseUnitPath } from './unit-path';
import type { Counts, JobDoc } from './types';

function newJob(s: ImportScope, ctx: Ctx, p: Pre): JobDoc {
  const at = s.now();
  return {
    orgId: p.orgId,
    unitId: p.unitId,
    kind: p.input.kind,
    status: 'staging',
    termId: p.input.termId,
    term: p.term,
    defaultGradingMinutesPerWeek: p.grading,
    fileRef: p.input.fileRef,
    mapping: p.input.mapping,
    chunks: 0,
    counts: EMPTY,
    issues: [],
    removalKeys: [],
    previousRoster: 0,
    additions: 0,
    commit: { next: 0, added: 0, changed: 0, unchanged: 0, removed: 0, skipped: 0, unmatched: 0 },
    refusal: null,
    createdAt: at.toISOString(),
    expiresAt: new Date(at.getTime() + ABANDON_DAYS * 86_400_000).toISOString(),
    deferredUntil: '',
    updatedAt: at.toISOString(),
    updatedBy: ctx.pid,
  };
}

export interface Pre {
  readonly orgId: string;
  readonly unitId: string;
  readonly input: CleanStart;
  readonly term: TermInput;
  readonly grading: number | null;
}

const saveNew = (s: ImportScope, id: string, job: JobDoc) =>
  s.tx.set(jobPath(job.orgId, job.unitId, id), job);

async function refuse(
  s: ImportScope,
  ctx: Ctx,
  base: JobDoc,
  importId: string,
  category: string,
): Promise<Begun> {
  saveNew(s, importId, { ...base, status: 'refused', refusal: category, expiresAt: null });
  const target = jobPath(base.orgId, base.unitId, importId);
  await audit(s, base.orgId, {
    actorId: ctx.pid,
    action: 'import.refused',
    target,
    after: { kind: base.kind, category },
  });
  return {
    importId,
    orgId: base.orgId,
    unitId: base.unitId,
    refused: category,
    chunks: [],
    issues: 0,
    counts: EMPTY,
  };
}

function countsOf(kind: string, out: Extract<Outcome, { refused: null }>): Counts {
  const roster = kind === 'roster';
  return {
    ...EMPTY,
    rows: out.rows,
    staged: out.staged.length,
    merged: out.merged,
    offerings: roster ? 0 : out.staged.length,
    people: roster ? out.staged.length : 0,
  };
}

async function accept(
  s: ImportScope,
  ctx: Ctx,
  base: JobDoc,
  importId: string,
  out: Extract<Outcome, { refused: null }>,
  newTerm: boolean,
): Promise<Begun> {
  const { orgId, unitId, kind, termId } = base;
  if (newTerm && base.term !== null)
    s.tx.set(termPath(orgId, termId), {
      orgId,
      ...base.term,
      createdAt: base.createdAt,
      updatedAt: base.createdAt,
      updatedBy: ctx.pid,
    });
  const chunks = chunkRows(kind, out.staged);
  const plan =
    kind === 'roster'
      ? await planRemovals(s, { orgId, unitId, termId }, out.staged)
      : { keys: [], previous: 0, added: 0 };
  const counts = countsOf(kind, out);
  saveNew(s, importId, {
    ...base,
    chunks: chunks.length,
    counts,
    issues: out.issues,
    removalKeys: plan.keys,
    previousRoster: plan.previous,
    additions: plan.added,
  });
  await audit(s, orgId, {
    actorId: ctx.pid,
    action: 'import.started',
    target: jobPath(orgId, unitId, importId),
    after: { kind, ...counts },
  });
  return { importId, orgId, unitId, refused: null, chunks, issues: out.issues.length, counts };
}

/** What the file is checked against: the organization's domains, the term and the grading default. */
export interface Prepared {
  readonly orgId: string;
  readonly unitId: string;
  readonly domains: readonly string[];
  readonly term: TermInput;
  readonly newTerm: boolean;
  readonly grading: number | null;
}

/** The checks that need no file: agreement, domains, term, grading default (R-IMP-002). */
export async function prepare(s: ImportScope, input: CleanStart): Promise<Prepared> {
  const { orgId, unitId } = parseUnitPath(input.unitPath);
  requireFileRef(input.fileRef, orgId, unitId);
  if (input.hostsFileRef !== undefined) requireFileRef(input.hostsFileRef, orgId, unitId);
  const domains = await requireOrg(s, orgId, unitId);
  const grading =
    input.kind === 'roster'
      ? await requireGradingDefault(s, orgId, input.defaultGradingMinutesPerWeek)
      : null;
  const { term, newTerm } = await loadTerm(s, orgId, input.termId, input.term);
  return { orgId, unitId, domains, term, newTerm, grading };
}

/** Saves the job for a file that was read and checked outside the transaction. */
export async function record(
  s: ImportScope,
  ctx: Ctx,
  input: CleanStart,
  out: Outcome,
): Promise<Begun> {
  const p = await prepare(s, input);
  const base = newJob(s, ctx, { ...p, input });
  const importId = `i${s.newId()}`;
  if (out.refused !== null) return refuse(s, ctx, base, importId, out.refused);
  return accept(s, ctx, base, importId, out, p.newTerm);
}
