import { recordInvalid } from './errors';
import { enqueue } from './enqueue';
import { jobPathOf, requireId } from './paths';
import { randomInt } from 'node:crypto';
import type { AudiencePort, Clock, JobIndex, Log, QueueTx, TxRunner } from './ports';
import { TEMPLATES } from './templates';
import type { TemplateKind } from './templates';
import { FAN_OUT_PAGE, MAX_JOBS_PER_RUN, MAX_PAGES_PER_JOB, RELEASE_DELAY_MS } from './types';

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
  /** Failed runs in a row; at 3 the job is parked and an ops alert is raised (R-NOT-027). */
  readonly failures?: number;
  readonly parked?: boolean;
  /** When the whole fan-out was queued; its competitive messages are sent only from then on. */
  readonly releasedAt?: string;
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

/** A job is parked after this many failed runs in a row. */
const MAX_FAILURES = 3;
/** Competitive messages are due in a random order, within this many milliseconds before the job started. */
const SPREAD_MS = 1000;

/** The same list in a random order: a Fisher-Yates shuffle on crypto-random numbers. */
// @rule R-NOT-026
export function shuffled<T>(list: readonly T[], pick: (max: number) => number = randomInt): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = pick(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export interface FanOutDeps extends Clock {
  readonly run: TxRunner;
  readonly jobs: JobIndex;
  readonly audience: AudiencePort;
  readonly log: Log;
  /** A number in [0, max); crypto-random unless a test supplies one. */
  readonly randomInt?: (max: number) => number;
}

/**
 * Queues one page of a job. Returns false when the job is gone, finished or waiting. A competitive
 * page is shuffled and each message gets its own random release time, so nobody is told first
 * because of their ID (R-NOT-026). An audience that is not ready (an event still changing) leaves
 * the job as it is for the next run.
 */
// @rule R-NOT-030
async function runPage(d: FanOutDeps, orgId: string, id: string): Promise<boolean> {
  const pick = d.randomInt ?? randomInt;
  return d.run(async (tx) => {
    const path = jobPathOf(orgId, id);
    const job = await tx.get<JobDoc>(path);
    if (job === undefined || job.done) return false;
    const page =
      job.audience === 'eligible'
        ? await d.audience.eligibleWorkers(orgId, job.target, job.cursor, FAN_OUT_PAGE)
        : await d.audience.activeWorkers(orgId, job.cursor, FAN_OUT_PAGE);
    if (page.hold === true) return false;
    if (page.personIds.length > FAN_OUT_PAGE) throw recordInvalid('An audience page was too big.');
    const race = TEMPLATES[job.kind].competitive;
    const people = race ? shuffled(page.personIds, pick) : page.personIds;
    for (const recipientId of people) {
      const sendAfter = race
        ? new Date(Date.parse(job.createdAt) - pick(SPREAD_MS)).toISOString()
        : undefined;
      await enqueue(tx, orgId, { ...job, recipientId, sendAfter, gate: race ? id : null }, d);
    }
    tx.set(path, {
      ...job,
      cursor: page.next,
      done: page.next === null,
      // Set once the last page is queued: one moment for the whole fan-out, 30 s later, so the
      // first page has no head start over the last (R-NOT-026).
      ...(page.next === null && race
        ? { releasedAt: new Date(d.now().getTime() + RELEASE_DELAY_MS).toISOString() }
        : {}),
      failures: 0,
      updatedAt: d.now().toISOString(),
    });
    return page.next !== null;
  });
}

/** Counts a failed run; the third in a row parks the job and raises an ops alert. */
// @rule R-NOT-027
async function recordFailure(d: FanOutDeps, orgId: string, id: string): Promise<void> {
  try {
    const parked = await d.run(async (tx) => {
      const path = jobPathOf(orgId, id);
      const job = await tx.get<JobDoc>(path);
      if (job === undefined) return false;
      const failures = (job.failures ?? 0) + 1;
      const park = failures >= MAX_FAILURES;
      tx.set(path, {
        ...job,
        failures,
        parked: park,
        done: park || job.done,
        ...(park && job.releasedAt === undefined ? { releasedAt: d.now().toISOString() } : {}),
        updatedAt: d.now().toISOString(),
      });
      return park;
    });
    if (parked) d.log('ops alert: fan-out job parked', { jobs: 1 });
  } catch {
    d.log('fan-out failure not recorded', { jobs: 1 });
  }
}

/**
 * Works off open fan-outs: up to 20 jobs and 25 pages of 200 each per run. Every page is its own
 * transaction, and the deterministic message IDs make a repeated page harmless. One job that
 * fails never stops the others (R-NOT-027).
 */
export async function runFanOut(
  d: FanOutDeps,
): Promise<{ jobs: number; pages: number; failed: number }> {
  const open = await d.jobs.listOpen(MAX_JOBS_PER_RUN);
  let pages = 0;
  let failed = 0;
  for (const ref of open) {
    try {
      for (let n = 0; n < MAX_PAGES_PER_JOB; n += 1) {
        const more = await runPage(d, ref.orgId, ref.id);
        pages += 1;
        if (!more) break;
      }
    } catch {
      failed += 1;
      await recordFailure(d, ref.orgId, ref.id);
    }
  }
  return { jobs: open.length, pages, failed };
}
