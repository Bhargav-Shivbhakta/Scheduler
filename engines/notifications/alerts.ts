import { enqueue } from './enqueue';
import { invalidInput, recordInvalid } from './errors';
import { startFanOut } from './jobs';
import { markPathOf, parseEventPath } from './paths';
import type {
  AlertCandidate,
  AlertSource,
  Clock,
  DirectoryPort,
  Log,
  NotificationsTx,
  TxRunner,
} from './ports';
import { ALERT_THRESHOLDS, alertKind, type AlertThreshold } from './templates';
import { MAX_RECIPIENTS } from './types';

const HOUR = 3_600_000;
const CANDIDATE_LIMIT = 200;
/** Only the last threshold also tells the host and the unit admin (R-NOT-004). */
const LAST_THRESHOLD: AlertThreshold = 24;

export interface AlertDeps extends Clock {
  readonly run: TxRunner;
  readonly source: AlertSource;
  readonly directory: DirectoryPort;
  readonly log: Log;
}

export interface AlertSummary {
  readonly events: number;
  readonly started: number;
  /** Events whose alert failed this run; the others still went out. */
  readonly failed: number;
}

const isThreshold = (h: number): h is AlertThreshold =>
  (ALERT_THRESHOLDS as readonly number[]).includes(h);

/** Thresholds now due and not yet sent, latest (closest to the start) last. */
function dueThresholds(c: AlertCandidate, now: number): AlertThreshold[] {
  const start = Date.parse(c.startsAt);
  if (Number.isNaN(start)) throw recordInvalid('An event start time is not valid.');
  if (c.status !== 'locked' || c.unfilledSlots < 1 || now >= start) return [];
  if (!c.alertHours.every(isThreshold)) throw invalidInput('An alert threshold has no template.');
  return c.alertHours
    .filter((h) => !c.alertsSent.includes(h) && start - h * HOUR <= now)
    .sort((a, b) => b - a);
}

async function notifyCoordinators(
  tx: NotificationsTx,
  d: AlertDeps,
  org: string,
  unitId: string,
  eventId: string,
  path: string,
): Promise<void> {
  const ref = parseEventPath(path);
  const hosts = await d.directory.hostsOf(org, path);
  const admins = await d.directory.adminsOf(org, unitId);
  if (hosts.length + admins.length > MAX_RECIPIENTS) throw recordInvalid('Too many recipients.');
  const send = (kind: string, ids: readonly string[]) =>
    Promise.all(
      ids.map((recipientId) =>
        enqueue(tx, org, { eventId, kind, recipientId, unitId, data: { path: ref.path } }, d),
      ),
    );
  await send('host_unfilled_24', hosts);
  await send('admin_unfilled_24', admins);
}

/**
 * One event, one transaction. A marker per threshold (create-only: a second create fails the
 * commit, so a repeated run or a retry finds it and does nothing) is the idempotency key (R-ALR-005). If several thresholds are due
 * at once only the latest alerts anyone; the older ones are marked and skipped. The alert fan-out
 * starts for eligible workers; at the last threshold the host and unit admin are told too.
 */
// @rule R-ALR-005
// @rule R-ALR-011
async function alertEvent(d: AlertDeps, c: AlertCandidate, due: readonly AlertThreshold[]) {
  const ref = parseEventPath(c.path);
  const latest = due[due.length - 1] as AlertThreshold;
  return d.run(async (tx) => {
    const markPath = (h: number) => markPathOf(ref.orgId, `${ref.eventId}_t${h}`);
    if ((await tx.get(markPath(latest))) !== undefined) return false;
    const at = d.now().toISOString();
    for (const h of due)
      // An older threshold may already have its own mark from an earlier run; it stays as it was.
      if ((await tx.get(markPath(h))) === undefined)
        tx.create(markPath(h), { path: ref.path, threshold: h, at, sent: h === latest });
    await startFanOut(
      tx,
      ref.orgId,
      {
        kind: alertKind(latest),
        eventId: ref.eventId,
        unitId: ref.unitId,
        data: { path: ref.path },
        startsAt: c.startsAt,
        audience: 'eligible',
        target: ref.path,
      },
      d,
    );
    if (latest === LAST_THRESHOLD)
      await notifyCoordinators(tx, d, ref.orgId, ref.unitId, ref.eventId, ref.path);
    return true;
  });
}

/**
 * The unfilled-alerts job (it runs every 15 minutes; the schedule is in `apps/functions`): for each locked event that still has
 * open slots (R-ALR-004), at 72, 48 and 24 hours before the start, to eligible workers
 * (R-ALR-001, R-ALR-002). Nothing is sent once the event has started.
 */
// @rule R-ALR-001
// @rule R-ALR-002
// @rule R-ALR-004
export async function runUnfilledAlerts(d: AlertDeps): Promise<AlertSummary> {
  const now = d.now();
  const found = await d.source.candidates(now.toISOString(), CANDIDATE_LIMIT);
  let started = 0;
  let failed = 0;
  for (const c of found) {
    try {
      const due = dueThresholds(c, now.getTime());
      if (due.length > 0 && (await alertEvent(d, c, due))) started += 1;
    } catch {
      // One bad event must not stop the alerts of the others (R-NOT-027).
      failed += 1;
      d.log('ops alert: unfilled alert failed for one event', { events: 1 });
    }
  }
  return { events: found.length, started, failed };
}
