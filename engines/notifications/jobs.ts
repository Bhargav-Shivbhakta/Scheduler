import { recordInvalid } from './errors';
import { enqueue } from './enqueue';
import { jobPathOf, requireId } from './paths';
import type { AudiencePort, Clock, JobIndex, QueueTx, TxRunner } from './ports';
import type { TemplateKind } from './templates';
import { FAN_OUT_PAGE, MAX_JOBS_PER_RUN, MAX_PAGES_PER_JOB } from './types';

export interface JobSpec {
  readonly kind: TemplateKind;
  /** The message ID part `{eventId}`; with the kind it also names the job. */
  readonly eventId: string;
  readonly unitId: string;
  readonly data: Readonly<Record<string, string | number>>;
  readonly startsAt: string | null;
  /** `eligible` workers of `target` (Rules), or every active `workers` of the organization. */
  readonly audience: 'eligible' | 'workers';
  readonly target: string;
}

/** `orgs/{o}/notificationJobs/{eventId}_{kind}`: a fan-out that is worked off in pages. */
export interface JobDoc extends JobSpec {
  readonly cursor: string | null;
  readonly done: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const idOf = (s: Pick<JobSpec, 'eventId' | 'kind'>): string => `${s.eventId}_${s.kind}`;

/**
 * Starts a fan-out in the caller's transaction (thousands of workers cannot be queued in one
 * transaction). The job ID is deterministic, so starting it twice changes nothing. Messages go
 * out later, a page at a time, with their own deterministic IDs.
 */
export async function startFanOut(
  tx: QueueTx,
  orgId: string,
  spec: JobSpec,
  clock: Clock,
): Promise<'started' | 'exists'> {
  const path = jobPathOf(requireId(orgId, 'organization'), idOf(spec));
  if ((await tx.get(path)) !== undefined) return 'exists';
  const at = clock.now().toISOString();
  const job: JobDoc = { ...spec, cursor: null, done: false, createdAt: at, updatedAt: at };
  tx.set(path, job);
  return 'started';
}

/** Queues one page of a job. Returns false when the job is gone or finished. */
async function runPage(
  run: TxRunner,
  clock: Clock,
  audience: AudiencePort,
  orgId: string,
  id: string,
): Promise<boolean> {
  return run(async (tx) => {
    const path = jobPathOf(orgId, id);
    const job = await tx.get<JobDoc>(path);
    if (job === undefined || job.done) return false;
    const page =
      job.audience === 'eligible'
        ? await audience.eligibleWorkers(orgId, job.target, job.cursor, FAN_OUT_PAGE)
        : await audience.activeWorkers(orgId, job.cursor, FAN_OUT_PAGE);
    if (page.personIds.length > FAN_OUT_PAGE) throw recordInvalid('An audience page was too big.');
    for (const recipientId of page.personIds)
      await enqueue(tx, orgId, { ...job, recipientId, sendAfter: undefined }, clock);
    tx.set(path, {
      ...job,
      cursor: page.next,
      done: page.next === null,
      updatedAt: clock.now().toISOString(),
    });
    return page.next !== null;
  });
}

export interface FanOutDeps extends Clock {
  readonly run: TxRunner;
  readonly jobs: JobIndex;
  readonly audience: AudiencePort;
}

/**
 * Works off open fan-outs: up to 20 jobs and 25 pages of 200 each per run. Every page is its own
 * transaction, and the deterministic message IDs make a repeated page harmless.
 */
export async function runFanOut(d: FanOutDeps): Promise<{ jobs: number; pages: number }> {
  const open = await d.jobs.listOpen(MAX_JOBS_PER_RUN);
  let pages = 0;
  for (const ref of open) {
    for (let n = 0; n < MAX_PAGES_PER_JOB; n += 1) {
      const more = await runPage(d.run, d, d.audience, ref.orgId, ref.id);
      pages += 1;
      if (!more) break;
    }
  }
  return { jobs: open.length, pages };
}
