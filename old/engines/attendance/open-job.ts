import type { BookingRuntime, TxScope } from '../booking';
import { eachPath, defaultJobLog } from './jobs-common';
import type { JobLog, JobResult, PathPage } from './jobs-common';
import { loadEvent } from './load';
import { parseEventPath } from './paths';
import { withRetry } from './retry';
import { writeTrail } from './trail';
import { iso, nowMs } from './validate';
import { loadWindow, windowPathOf } from './window';

/** The check-in opening job runs every minute (P-56, R-CHK-032). */
export const OPEN_SCHEDULE = 'every 1 minutes';

/**
 * Where the job looks: `locked` events with `startsAt` in `(from, to]` whose window is missing or
 * not yet notified, one bounded page at a time, read outside any transaction (hints only; each
 * event is read again inside its own transaction).
 */
export interface OpenSource {
  dueEvents(from: string, to: string, after: string | undefined, limit: number): Promise<PathPage>;
}

async function openOne(scope: TxScope, eventPath: string): Promise<boolean> {
  const ref = parseEventPath(eventPath);
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  const { doc } = await loadWindow(scope.tx, ref, event, now);
  if (event.status !== 'locked' || doc.openNotified || now < event.opensAt) return false;
  const late = now >= Date.parse(doc.closesAt);
  scope.tx.set(windowPathOf(ref), { ...doc, openNotified: true, updatedAt: iso(now) });
  if (late) return false;
  await writeTrail(scope, ref.orgId, {
    actorId: 'system',
    action: 'attendance.windowOpened',
    target: windowPathOf(ref),
    subjectId: ref.eventId,
    after: { eventPath, closesAt: doc.closesAt },
    event: { type: 'attendance.windowOpened', payload: { eventPath } },
  });
  return true;
}

/**
 * Opens check-in for every event whose window has begun: creates or marks the window and emits
 * `attendance.windowOpened` once, which Notifications turns into the required push and email to
 * each host (R-CHK-032, R-NOT-047). An event first seen after its close gets no notice. Safe to
 * repeat: `openNotified` makes a second run change nothing.
 */
// @rule R-CHK-032
export async function openCheckInWindows(
  source: OpenSource,
  runtime: BookingRuntime,
  now: Date,
  log: JobLog = defaultJobLog,
): Promise<JobResult> {
  const from = iso(now.getTime() - 10 * 60_000);
  const to = iso(now.getTime() + 15 * 60_000);
  return eachPath(
    (after, limit) => source.dueEvents(from, to, after, limit),
    (path) => withRetry(runtime, (scope) => openOne(scope, path)),
    log,
  );
}
