import { markEndingNoticeSent } from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
import type { AccessRuntimes } from './access-handlers';
import { eventKey, queueNotice } from './access-queue';
import type { AccessRow, Cursor } from './access-source';
import {
  DAY,
  MAX_PAGES,
  NOTICE_HOUR,
  NOTICE_PAGES,
  PAGE,
  hourIn,
  orgOf,
  unitOf,
} from './access-job-shared';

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
  const hours = new Map<string, number>();
  const perUnit = new Map<string, number>();
  let failed = 0;
  let after: Cursor | undefined;
  for (let n = 0; n < NOTICE_PAGES; n++) {
    const { rows, next } = await rt.source.endingBetween(
      new Date(nowMs).toISOString(),
      until,
      PAGE,
      after,
    );
    for (const r of rows) {
      if (r.noticeSentFor === r.endsAt) continue;
      try {
        if (!hours.has(orgOf(r)))
          hours.set(orgOf(r), hourIn(nowMs, await rt.source.zoneOf(orgOf(r))));
        if ((hours.get(orgOf(r)) as number) < NOTICE_HOUR) continue;
        if (await markOne(rt, r)) perUnit.set(r.unitPath, (perUnit.get(r.unitPath) ?? 0) + 1);
      } catch {
        failed += 1;
      }
    }
    if (next === null) break;
    after = next;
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
  let queued = 0;
  let failed = 0;
  let after: Cursor | undefined;
  for (let n = 0; n < MAX_PAGES; n++) {
    const { rows, next } = await rt.source.startedBetween(
      since,
      new Date(nowMs).toISOString(),
      PAGE,
      after,
    );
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
    if (next === null) break;
    after = next;
  }
  return { queued, failed };
}
