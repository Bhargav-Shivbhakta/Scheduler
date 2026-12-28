import type { StepEnv } from './commit-course';
import { hashId } from './paths';
import { audit, event, identityTrail } from './trail';

/**
 * The unit's default grading minutes, set through Identity. A change is audited with before and
 * after and announced (`ledger.allocationChanged`, a required notice); it never rewrites a week
 * that is already written.
 */
export async function gradingDefault(env: StepEnv, pid: string): Promise<void> {
  const { s, job, importId } = env;
  const minutes = job.defaultGradingMinutesPerWeek as number;
  const written = await env.deps.identity.setGradingDefault(
    env.ctx,
    env.unitPath,
    pid,
    minutes,
    s.identity,
  );
  await identityTrail(s, job.orgId, written);
  if (!written.value.changed) return;
  const id = hashId('g', `${importId}|${pid}`);
  const before = written.value.before === null ? {} : { before: { minutes: written.value.before } };
  await audit(s, job.orgId, {
    actorId: env.ctx.pid,
    action: 'import.gradingDefault',
    target: env.unitPath,
    after: { minutes },
    ...before,
    subjectIds: [pid],
    id,
  });
  await event(
    s,
    job.orgId,
    'ledger.allocationChanged',
    { orgId: job.orgId, unitId: job.unitId, personId: pid, minutes },
    id,
  );
}
