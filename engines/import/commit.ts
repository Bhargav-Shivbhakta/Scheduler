import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { removalsStep } from './commit-removal';
import { countsStep, hostsStep, offeringsStep } from './commit-course';
import type { StepEnv, StepTally } from './commit-course';
import { peopleStep, recordsStep } from './commit-roster';
import { deletionBlocked } from './holds';
import { destroyFile } from './destroy';
import { ImportError, invalid } from './errors';
import { finalStep, purgeStaging } from './commit-final';
import { loadJob, requireStatus, saveJob } from './job';
import { requireAdditionConfirmation } from './commit-additions';
import { requireAccessEnd } from './commit-access';
import { REMOVAL_COUNT, REMOVAL_PERCENT, REMOVALS_PER_STEP } from './limits';
import { requireId } from './paths';
import type { ImportDeps } from './ports';
import { parseUnitPath } from './unit-path';
import type { CommitStats, JobDoc } from './types';

export interface CommitInput {
  readonly unitPath: string;
  readonly importId: string;
  /** The admin types the number of people who will lose access (0 or more). */
  readonly confirmRemovals?: number;
  readonly confirmRemovalsAgain?: boolean;
  /** A roster commit needs the admin to tick the attestation (ATTESTATION_TEXT). */
  readonly attestStudentEmployees?: boolean;
  /** The typed number of people being added, when it is over the threshold. */
  readonly confirmAdditions?: number;
}

export interface CommitResult {
  readonly status: 'committed';
  readonly stats: CommitStats;
}

/** The ordered, numbered steps of a commit; the job's `commit.next` is its only progress mark. */
export function planSteps(job: JobDoc): string[] {
  const out: string[] = [];
  for (let i = 0; i < job.chunks; i++) {
    if (job.kind === 'schedule') out.push(`H${i}`, `O${i}`);
    else if (job.kind === 'enrollment') out.push(`E${i}`);
    else out.push(`P${i}`, `R${i}`);
  }
  const batches = Math.ceil(job.removalKeys.length / REMOVALS_PER_STEP);
  for (let i = 0; i < batches; i++) out.push(`X${i}`);
  out.push('F');
  return out;
}

/** True when removals need a second confirmation: over 10% of the roster or over 20 people. */
export function needsSecondConfirmation(job: JobDoc): boolean {
  const n = job.removalKeys.length;
  return n > REMOVAL_COUNT || n * 100 > job.previousRoster * REMOVAL_PERCENT;
}

/** The two typed confirmations a roster commit needs before anyone loses access (I9-1). */
export function requireRemovalConfirmation(job: JobDoc, input: CommitInput): void {
  const n = job.removalKeys.length;
  if (n === 0) return;
  if (input.confirmRemovals !== n)
    throw new ImportError(
      'REMOVALS_NOT_CONFIRMED',
      'Type the number of people who will lose access.',
    );
  if (needsSecondConfirmation(job) && input.confirmRemovalsAgain !== true)
    throw new ImportError(
      'SECOND_CONFIRMATION_REQUIRED',
      'These removals need a second confirmation.',
    );
}

const BODIES: Record<string, (e: StepEnv, i: number) => Promise<StepTally>> = {
  H: hostsStep,
  O: offeringsStep,
  E: countsStep,
  P: peopleStep,
  R: recordsStep,
  X: removalsStep,
};

function addTo(c: CommitStats, t: StepTally, next: number): CommitStats {
  return {
    next,
    added: c.added + t.added,
    changed: c.changed + t.changed,
    unchanged: c.unchanged + t.unchanged,
    removed: c.removed + t.removed,
    skipped: c.skipped + t.skipped,
    unmatched: c.unmatched + t.unmatched,
  };
}

async function runStep(
  ctx: Ctx,
  at: { orgId: string; unitId: string; importId: string },
  steps: readonly string[],
  index: number,
  deps: ImportDeps,
): Promise<boolean> {
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, at.orgId, at.unitId, at.importId);
    if (job.commit.next > index) return false;
    if (job.commit.next !== index)
      throw new ImportError('WRONG_STATE', 'The commit steps are out of order.');
    const step = steps[index] as string;
    const env: StepEnv = {
      ctx,
      s,
      job,
      importId: at.importId,
      unitPath: `orgs/${at.orgId}/units/${at.unitId}`,
      deps,
      step,
    };
    if (step === 'F') {
      await finalStep(env);
      return true;
    }
    const tally = await (BODIES[step.slice(0, 1)] as (e: StepEnv, i: number) => Promise<StepTally>)(
      env,
      Number(step.slice(1)),
    );
    saveJob(s, at.importId, { ...job, commit: addTo(job.commit, tally, index + 1) }, ctx.pid);
    return false;
  });
}

async function begin(
  ctx: Ctx,
  at: { orgId: string; unitId: string; importId: string },
  input: CommitInput,
  deps: ImportDeps,
): Promise<JobDoc> {
  return deps.runtime.transact(async (s) => {
    const job = await loadJob(s, at.orgId, at.unitId, at.importId);
    requireStatus(job, 'review', 'committing', 'committed');
    if (job.status !== 'review') return job;
    if (job.issues.some((i) => i.status === 'open' && i.severity !== 'info'))
      throw new ImportError('OPEN_ISSUES', 'Fix or accept every issue before committing.');
    requireRemovalConfirmation(job, input);
    if (job.kind === 'roster') await requireAccessEnd(s, at, job.termId);
    await requireAdditionConfirmation(s, ctx, at, job, input);
    const next = { ...job, status: 'committing' as const };
    saveJob(s, at.importId, next, ctx.pid);
    return next;
  });
}

/**
 * Commits a reviewed import in numbered steps, each its own transaction that also moves the
 * job's `commit.next`, so a repeated or resumed call never repeats a step (R-IMP-018). Unit
 * admins only. Nothing is live before this; a crash is finished by calling it again.
 */
// @rule R-IMP-002
// @rule R-IMP-018
export async function commitImport(
  ctx: Ctx,
  raw: unknown,
  deps: ImportDeps,
): Promise<CommitResult> {
  const input = raw as CommitInput;
  requireRole(ctx, input?.unitPath, 'unit_admin');
  if (input.confirmRemovals !== undefined && !Number.isSafeInteger(input.confirmRemovals))
    throw invalid('The confirmation is not valid.');
  const { orgId, unitId } = parseUnitPath(input.unitPath);
  const at = { orgId, unitId, importId: requireId(input.importId, 'import') };
  const job = await begin(ctx, at, input, deps);
  const steps = planSteps(job);
  for (let i = job.commit.next; i < steps.length; i++) {
    if (await runStep(ctx, at, steps, i, deps)) break;
  }
  // A legal hold, or holds that cannot be read, defer the deletion; the sweep finishes it (T-54 (6)).
  if (!(await deletionBlocked(deps, at))) {
    await destroyFile(deps, orgId, unitId, at.importId, 'committed');
    await purgeStaging(deps, at);
  }
  const done = await deps.runtime.transact((s) => loadJob(s, orgId, unitId, at.importId));
  return { status: 'committed', stats: done.commit };
}
