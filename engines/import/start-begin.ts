import type { Ctx } from '../identity';
import { audit } from './trail';
import type { StartInput } from './start-input';
import { ABANDON_DAYS } from './limits';
import { jobPath, requireFileRef, termPath } from './paths';
import { loadTerm, requireGradingDefault, requireOrg } from './preflight';
import type { TermInput } from './preflight';
import type { ImportDeps, ImportScope } from './ports';
import { planRemovals } from './removal-plan';
import { analyzeBytes } from './run-analysis';
import type { Outcome } from './run-analysis';
import { chunkRows } from './stage';
import { parseUnitPath } from './unit-path';
import type { Counts, JobDoc, Staged } from './types';

export const EMPTY: Counts = {
  rows: 0,
  staged: 0,
  offerings: 0,
  merged: 0,
  people: 0,
  busyOnly: 0,
};

export interface Begun {
  readonly importId: string;
  readonly orgId: string;
  readonly unitId: string;
  readonly refused: string | null;
  readonly chunks: Staged[][];
  readonly issues: number;
  readonly counts: Counts;
}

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
    mapping: p.input.mapping ?? {},
    chunks: 0,
    counts: EMPTY,
    issues: [],
    removalKeys: [],
    previousRoster: 0,
    commit: { next: 0, added: 0, changed: 0, unchanged: 0, removed: 0, skipped: 0, unmatched: 0 },
    refusal: null,
    createdAt: at.toISOString(),
    expiresAt: new Date(at.getTime() + ABANDON_DAYS * 86_400_000).toISOString(),
    updatedAt: at.toISOString(),
    updatedBy: ctx.pid,
  };
}

export interface Pre {
  readonly orgId: string;
  readonly unitId: string;
  readonly input: StartInput;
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
  saveNew(s, importId, { ...base, status: 'refused', refusal: category });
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
      : { keys: [], previous: 0 };
  const counts = countsOf(kind, out);
  saveNew(s, importId, {
    ...base,
    chunks: chunks.length,
    counts,
    issues: out.issues,
    removalKeys: plan.keys,
    previousRoster: plan.previous,
  });
  await audit(s, orgId, {
    actorId: ctx.pid,
    action: 'import.started',
    target: jobPath(orgId, unitId, importId),
    after: { kind, ...counts },
  });
  return { importId, orgId, unitId, refused: null, chunks, issues: out.issues.length, counts };
}

/** Checks the organization, term and grading default, reads and analyses the file, saves the job. */
export async function begin(
  s: ImportScope,
  ctx: Ctx,
  input: StartInput,
  deps: ImportDeps,
): Promise<Begun> {
  const { orgId, unitId } = parseUnitPath(input.unitPath);
  requireFileRef(input.fileRef, orgId, unitId);
  const domains = await requireOrg(s, orgId, unitId);
  const grading =
    input.kind === 'roster'
      ? await requireGradingDefault(s, orgId, input.defaultGradingMinutesPerWeek)
      : null;
  const { term, newTerm } = await loadTerm(s, orgId, input.termId, input.term);
  const base = newJob(s, ctx, { orgId, unitId, input, term, grading });
  const bytes = await deps.files.read(input.fileRef);
  const out = await analyzeBytes(input.kind, bytes, input.mapping ?? {}, {
    orgId,
    domains,
    directory: deps.directory,
  });
  const importId = `i${s.newId()}`;
  return out.refused === null
    ? accept(s, ctx, base, importId, out, newTerm)
    : refuse(s, ctx, base, importId, out.refused);
}
