import { closeExpiredWorker, markEndingNoticeSent } from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
import type { AccessRuntimes } from './access-handlers';
import { eventKey, queueNotice } from './access-queue';
import type { AccessRow } from './access-source';

export const CLOSE_SCHEDULE = 'every 15 minutes';
export const NOTICE_SCHEDULE = 'every 60 minutes';
export const PAGE = 100;
export const MAX_PAGES = 20;
export const MAX_FAILURES = 3;
/** The 7-day notice goes out from 09:00 org time (R-NOT-050). */
export const NOTICE_HOUR = 9;
const DAY = 86_400_000;
const SCAN = 1000;

export interface CloseReport {
  readonly closed: number;
  readonly skipped: number;
  readonly failed: number;
  readonly blocked: number;
}

const keyOf = (r: AccessRow): string => `${r.unitPath}/${r.personId}`;
const failurePath = (r: AccessRow): string => `${r.unitPath}/accessCloseFailures/${r.personId}`;
const orgOf = (r: AccessRow): string => r.unitPath.split('/')[1] as string;
const unitOf = (r: AccessRow): string => r.unitPath.split('/')[3] as string;

/** The org-zone hour of an instant (0 to 23), by IANA rules, so a DST day has its real hours. */
export function hourIn(ms: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  return Number(parts.find((p) => p.type === 'hour')?.value);
}

async function failures(rt: AccessRuntimes, r: AccessRow): Promise<number> {
  const found = await rt.identity.transact((d) => d.tx.get<{ count: number }>(failurePath(r)));
  return found?.count ?? 0;
}

/** Counts a failed close; the third blocks the membership and raises an alert that names no one. */
async function noteFailure(rt: AccessRuntimes, r: AccessRow, count: number): Promise<void> {
  const next = count + 1;
  await rt.identity.transact((d) => {
    d.tx.set(failurePath(r), {
      count: next,
      updatedAt: d.now().toISOString(),
      category: 'identity',
    });
    return Promise.resolve();
  });
  if (next >= MAX_FAILURES)
    console.error(
      JSON.stringify({ alert: 'access_close_blocked', unitId: unitOf(r), failures: next }),
    );
}

function closeOne(rt: AccessRuntimes, r: AccessRow): Promise<boolean> {
  return rt.identity.transact(async (deps) => {
    const written = await closeExpiredWorker(r.unitPath, r.personId, deps);
    await writeTrail(deps, orgOf(r), written);
    return written.value.closed;
  });
}

/**
 * The close job (every 15 minutes, P-49 (4)): pages of 100, at most 20 pages, one membership per
 * transaction, each failure caught on its own so one poisoned record never stops the run. The
 * engine re-reads the window, so a membership extended since it was listed is skipped. Access is
 * refused at the exact instant anyway; this job releases the shifts and closes the role.
 */
// @rule R-ACC-035
export async function closeExpiredJob(rt: AccessRuntimes, now: () => Date): Promise<CloseReport> {
  const seen = new Set<string>();
  const report = { closed: 0, skipped: 0, failed: 0, blocked: 0 };
  for (let page = 0; page < MAX_PAGES; page++) {
    const rows = await rt.source.ended(now().toISOString(), PAGE);
    const fresh = rows.filter((r) => !seen.has(keyOf(r)));
    if (fresh.length === 0) break;
    for (const r of fresh) {
      seen.add(keyOf(r));
      const before = await failures(rt, r).catch(() => 0);
      if (before >= MAX_FAILURES) report.blocked += 1;
      else await closeAndCount(rt, r, before, report);
    }
  }
  return report;
}

async function closeAndCount(
  rt: AccessRuntimes,
  r: AccessRow,
  before: number,
  report: { closed: number; skipped: number; failed: number },
) {
  try {
    if (await closeOne(rt, r)) report.closed += 1;
    else report.skipped += 1;
  } catch {
    report.failed += 1;
    await noteFailure(rt, r, before).catch(() => undefined);
  }
}

export interface NoticeReport {
  readonly workers: number;
  readonly units: number;
  readonly failed: number;
}

function markOne(rt: AccessRuntimes, r: AccessRow): Promise<boolean> {
  return rt.identity.transact(async (deps) => {
    const written = await markEndingNoticeSent(r.unitPath, r.personId, deps);
    await writeTrail(deps, orgOf(r), written);
    if (!written.value.marked) return false;
    const key = eventKey('ending', unitOf(r), written.value.endsAt);
    const notice = {
      kind: 'access_ending',
      key,
      recipientId: r.personId,
      unitId: unitOf(r),
    } as const;
    await queueNotice(deps, orgOf(r), notice);
    return true;
  });
}

async function tellAdmins(rt: AccessRuntimes, unitPath: string, count: number, nowMs: number) {
  const orgId = unitPath.split('/')[1] as string;
  const unitId = unitPath.split('/')[3] as string;
  const admins = await rt.source.adminsOf(unitPath);
  const key = eventKey('endingadmin', unitId, Math.floor(nowMs / 3_600_000));
  await rt.identity.transact(async (deps) => {
    for (const a of admins)
      await queueNotice(deps, orgId, {
        kind: 'access_ending_admin',
        key,
        recipientId: a,
        unitId,
        count,
      });
  });
}

/**
 * The 7-day notice (hourly, from 09:00 org time): marks each end date once and queues the
 * worker's notice in the same transaction, then one count notice per unit for its coordinators.
 */
// @rule R-NOT-050
export async function endingNoticeJob(rt: AccessRuntimes, now: () => Date): Promise<NoticeReport> {
  const nowMs = now().getTime();
  const until = new Date(nowMs + 7 * DAY).toISOString();
  const rows = await rt.source.endingBetween(new Date(nowMs).toISOString(), until, SCAN);
  const hours = new Map<string, number>();
  const perUnit = new Map<string, number>();
  let failed = 0;
  for (const r of rows) {
    try {
      if (!hours.has(orgOf(r)))
        hours.set(orgOf(r), hourIn(nowMs, await rt.source.zoneOf(orgOf(r))));
      if ((hours.get(orgOf(r)) as number) < NOTICE_HOUR) continue;
      if (await markOne(rt, r)) perUnit.set(r.unitPath, (perUnit.get(r.unitPath) ?? 0) + 1);
    } catch {
      failed += 1;
    }
  }
  for (const [unitPath, count] of perUnit)
    await tellAdmins(rt, unitPath, count, nowMs).catch(() => void (failed += 1));
  const workers = [...perUnit.values()].reduce((a, b) => a + b, 0);
  return { workers, units: perUnit.size, failed };
}

/** The welcome notice for access that began in the last 48 hours: once per start (R-NOT-050). */
export async function welcomeJob(rt: AccessRuntimes, now: () => Date) {
  const nowMs = now().getTime();
  const since = new Date(nowMs - 2 * DAY).toISOString();
  const rows = await rt.source.startedBetween(since, new Date(nowMs).toISOString(), SCAN);
  let queued = 0;
  let failed = 0;
  for (const r of rows.filter((x) => x.kind === 'temporary')) {
    const notice = {
      kind: 'access_welcome',
      key: eventKey('welcome', unitOf(r), r.startsAt),
      recipientId: r.personId,
      unitId: unitOf(r),
    } as const;
    try {
      await rt.identity.transact((deps) => queueNotice(deps, orgOf(r), notice));
      queued += 1;
    } catch {
      failed += 1;
    }
  }
  return { queued, failed };
}
