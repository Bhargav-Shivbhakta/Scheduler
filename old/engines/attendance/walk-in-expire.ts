import type { BookingRuntime, TxScope } from '../booking';
import { loadEvent } from './load';
import { eachPath, defaultJobLog } from './jobs-common';
import type { JobLog, JobResult, PathPage } from './jobs-common';
import { parseEventPath } from './paths';
import { withRetry } from './retry';
import { parseSubstitution } from './substitution';
import { closeWithout } from './walk-in-close';
import { instantOf, nowMs } from './validate';

/** The expiry job runs every 15 minutes (P-59). */
export const EXPIRE_SCHEDULE = 'every 15 minutes';

/** Where the job looks: `pending` substitutions whose `expiresAt` is at or before `now`. */
export interface SubstitutionSource {
  dueSubstitutions(now: string, after: string | undefined, limit: number): Promise<PathPage>;
}

async function expireOne(scope: TxScope, subPath: string): Promise<boolean> {
  const raw = await scope.tx.get<unknown>(subPath);
  if (raw === undefined) return false;
  const sub = parseSubstitution(raw);
  const now = nowMs(scope.now);
  if (sub.status !== 'pending' || now < (instantOf(sub.expiresAt) as number)) return false;
  const eventPath = `${subPath.split('/substitutions/')[0]}/events/${sub.eventId}`;
  const event = await loadEvent(scope.tx, parseEventPath(eventPath), eventPath);
  const ref = parseEventPath(eventPath);
  const s = { subPath, outcome: 'expired', now, actorId: 'system', reason: null } as const;
  await closeWithout(scope, ref, sub, { ...s, originalAbsent: null, hostIds: event.hostIds });
  return true;
}

/**
 * Closes every substitution nobody decided in 24 hours (P-59): the walk-in gets nothing, the
 * original stays `unconfirmed` with minutes counted for the coordinator to resolve. Never a
 * no-show by itself. A decision against the expiry in the same moment is one transaction on the
 * substitution document: one wins and the other finds it no longer pending.
 */
// @rule R-CHK-039
export async function expireSubstitutions(
  source: SubstitutionSource,
  runtime: BookingRuntime,
  now: Date,
  log: JobLog = defaultJobLog,
): Promise<JobResult> {
  return eachPath(
    (after, limit) => source.dueSubstitutions(now.toISOString(), after, limit),
    (path) => withRetry(runtime, (scope) => expireOne(scope, path)),
    log,
  );
}
