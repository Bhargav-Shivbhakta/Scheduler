import type { StepEnv } from './commit-course';
import { ENROLLMENT_PAGE } from './limits';
import { duePath, emailKey, enrollmentPath, enrollmentsOf, removalPath, sourcePath } from './paths';

/**
 * A re-import replaces this unit and term's enrollments: the ones no longer on the roster are
 * deleted (T-54 (9)), unless a legal hold defers deletion.
 */
export async function dropStale(env: StepEnv, pid: string, keep: readonly string[]): Promise<void> {
  const { s, job } = env;
  let after: string | undefined;
  for (;;) {
    const page = await s.tx.listWhere<{ unitId?: string }>(
      enrollmentsOf(job.orgId, pid),
      'termId',
      job.termId,
      ENROLLMENT_PAGE,
      after,
    );
    for (const e of page)
      if (e.data.unitId === job.unitId && !keep.includes(e.id))
        s.tx.delete(enrollmentPath(job.orgId, pid, e.id));
    const last = page[page.length - 1];
    if (page.length < ENROLLMENT_PAGE || last === undefined) return;
    after = last.id;
  }
}

/** Marks the person as present in this term's file, and drops a parked removal or undo mark. */
export async function noteSource(env: StepEnv, pid: string, emailLower: string): Promise<void> {
  const { s, job } = env;
  const key = emailKey(emailLower);
  s.tx.set(sourcePath(job.orgId, job.unitId, job.termId, key), {
    orgId: job.orgId,
    unitId: job.unitId,
    termId: job.termId,
    emailLower,
  });
  if ((await s.tx.get(duePath(job.orgId, job.unitId, job.termId, key))) !== undefined)
    s.tx.delete(duePath(job.orgId, job.unitId, job.termId, key));
  const removed = await s.tx.get(removalPath(job.orgId, job.unitId, job.termId, pid));
  if (removed !== undefined) s.tx.delete(removalPath(job.orgId, job.unitId, job.termId, pid));
}
