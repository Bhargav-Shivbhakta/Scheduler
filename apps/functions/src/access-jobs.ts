import { closeExpiredWorker } from '@scheduler/engine-identity';
import { writeTrail } from './audit-trail';
import type { AccessRuntimes } from './access-handlers';
import type { AccessRow, Cursor } from './access-source';
import { MAX_PAGES, PAGE, orgOf, unitOf } from './access-job-shared';

export * from './access-notice-jobs';
export { MAX_PAGES, NOTICE_HOUR, PAGE, hourIn } from './access-job-shared';

export const CLOSE_SCHEDULE = 'every 15 minutes';
export const NOTICE_SCHEDULE = 'every 60 minutes';
export const MAX_FAILURES = 3;

export interface CloseReport {
  readonly closed: number;
  readonly skipped: number;
  readonly failed: number;
  readonly blocked: number;
}

const failurePath = (r: AccessRow): string => `${r.unitPath}/accessCloseFailures/${r.personId}`;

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
 * The close job (every 15 minutes, P-49 (4)): pages of 100 by cursor (T-77), at most 20 pages, one membership per
 * transaction, each failure caught on its own so one poisoned record never stops the run. The
 * engine re-reads the window, so a membership extended since it was listed is skipped. Access is
 * refused at the exact instant anyway; this job releases the shifts and closes the role.
 */
// @rule R-ACC-035
export async function closeExpiredJob(rt: AccessRuntimes, now: () => Date): Promise<CloseReport> {
  const report = { closed: 0, skipped: 0, failed: 0, blocked: 0 };
  const nowIso = now().toISOString();
  let after: Cursor | undefined;
  for (let n = 0; n < MAX_PAGES; n++) {
    const { rows, next } = await rt.source.ended(nowIso, PAGE, after);
    for (const r of rows) {
      const before = await failures(rt, r).catch(() => 0);
      if (before >= MAX_FAILURES) report.blocked += 1;
      else await closeAndCount(rt, r, before, report);
    }
    if (next === null) break;
    after = next;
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
