import { record, recordRead } from '../audit';
import type { Disclosure } from '../audit';
import type { TxScope } from '../booking';
import type { Ctx } from '../identity';
import { checkCtx, notAuthorized } from './guard';
import { buildAssignees } from './host-view-rows';
import type { HostAssignee } from './host-view-rows';
import { loadEvent } from './load';
import { parseEventPath, unitPathOf } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { allowAttendanceField } from './trail';
import { ATTENDANCE_CATEGORY, CONTEST_WINDOW_MS } from './types';
import { asRecord, nowMs } from './validate';
import { loadWindow } from './window';
import { windowFields } from './window-view';
import type { WindowFields } from './window-view';

export type { HostAssignee, HostStatus } from './host-view-rows';

export interface HostViewAnswer {
  readonly assignees: readonly HostAssignee[];
  readonly window: WindowFields;
  readonly cancelled: boolean;
  /** Present (true) once the 21-day contest period after the close ended: counts only, no roster (L19-16). */
  readonly rosterClosed?: true;
}

/** Repeat reads by one host of one exam with the same people inside 15 minutes count as one record. */
export const VIEW_COALESCE_MS = 15 * 60_000;

/** The one answer for every refusal: not yours, not there, other unit, other org (Legal L19-10). */
const refused = () => notAuthorized("This exam isn't one of yours.");

const isRefusal = (e: unknown): boolean =>
  e instanceof Error && (e as { code?: unknown }).code === 'NOT_AUTHORIZED';

const viewsPathOf = (ref: EventRef, pid: string): string =>
  `${unitPathOf(ref)}/hostViews/${ref.eventId}_${pid}`;

/** The disclosure of a read: trial orgs use the trial labels (T-22, L19-2). */
function disclosureOf(ctx: Ctx, trial: boolean, subjectIds: string[]): Disclosure {
  return {
    subjectIds,
    recipient: ctx.pid,
    recipientKind: trial ? 'trial_participant' : 'school_official',
    basis: trial ? 'trial_consent' : 'legitimate_educational_interest',
    purpose: 'exam_supervision',
    categories: [ATTENDANCE_CATEGORY],
  };
}

/**
 * Writes the audit for one read, in the read's own transaction (no record, no data). With people
 * it is a T-22 disclosure, merged into the last one when the same host reads the same people
 * again within 15 minutes (the count lives in a server-only counter, since audit entries are
 * create-only); with nobody it is an ordinary entry with no subjects (Legal L19-3, L19-6).
 */
// @rule R-API-059
async function auditRead(scope: TxScope, ctx: Ctx, ref: EventRef, ids: string[], trial: boolean) {
  const eventPath = `${unitPathOf(ref)}/events/${ref.eventId}`;
  const write = { newId: scope.newId, now: scope.now, allowField: allowAttendanceField };
  if (ids.length === 0) {
    const entry = {
      actorId: ctx.pid,
      action: 'attendance.hostViewed',
      target: eventPath,
      categories: [ATTENDANCE_CATEGORY],
      after: { count: 0 },
    };
    await record(scope.auditTx, ctx.orgId, entry, write);
    return;
  }
  const key = [...ids].sort().join(',');
  const path = viewsPathOf(ref, ctx.pid);
  const now = scope.now().getTime();
  const last = asRecord(await scope.tx.get<unknown>(path));
  const fresh =
    last !== undefined &&
    last['key'] === key &&
    typeof last['firstAt'] === 'number' &&
    now - last['firstAt'] < VIEW_COALESCE_MS;
  if (fresh) {
    const views = (typeof last['views'] === 'number' ? last['views'] : 1) + 1;
    scope.tx.set(path, { ...last, views, lastAt: now });
    return;
  }
  await recordRead(scope.auditTx, ctx, eventPath, disclosureOf(ctx, trial, ids), scope);
  scope.tx.set(path, { key, firstAt: now, lastAt: now, views: 1, updatedBy: 'system' });
}

async function viewOnce(scope: TxScope, ctx: Ctx, ref: EventRef, eventPath: string) {
  const now = nowMs(scope.now);
  const roles = ctx.units[ref.unitId] ?? [];
  if (ref.orgId !== ctx.orgId || !roles.includes('host')) throw refused();
  const raw = asRecord(await scope.tx.get<unknown>(eventPath));
  if (raw === undefined) throw refused();
  const event = await loadEvent(scope.tx, ref, eventPath);
  if (!event.hostIds.includes(ctx.pid)) throw refused();
  const win = (await loadWindow(scope.tx, ref, event, now)).doc;
  const window = windowFields(win, event.endsAt, now, true);
  const trial = asRecord(await scope.tx.get<unknown>(`orgs/${ref.orgId}`))?.['kind'] === 'trial';
  const cancelled = event.status === 'cancelled' || raw['cancelling'] === true;
  const closed = now >= Date.parse(win.closesAt) + CONTEST_WINDOW_MS;
  const assignees =
    cancelled || closed
      ? []
      : await buildAssignees(scope, { ctx, ref, eventPath, win, event, now });
  await auditRead(
    scope,
    ctx,
    ref,
    assignees.map((a) => a.personId),
    trial,
  );
  return {
    assignees,
    window,
    cancelled,
    ...(closed && !cancelled ? { rosterClosed: true as const } : {}),
  };
}

/** Each refusal is audited in a transaction of its own, so it cannot undo itself. */
async function auditRefusal(deps: AttendanceDeps, ctx: Ctx, eventPath: string): Promise<void> {
  const [, org, , unit] = eventPath.split('/');
  const mine = org === ctx.orgId && typeof unit === 'string';
  await withRetry(deps.runtime, async (scope) => {
    const write = { newId: scope.newId, now: scope.now, allowField: allowAttendanceField };
    await record(
      scope.auditTx,
      ctx.orgId,
      {
        actorId: ctx.pid,
        action: 'attendance.hostViewRefused',
        target: mine ? eventPath : `orgs/${ctx.orgId}/people/${ctx.pid}`,
        categories: [ATTENDANCE_CATEGORY],
        reason: 'not_your_exam',
        after: { eventPath },
      },
      write,
    );
  });
}

/**
 * `attendance.hostView(eventPath)`: the assigned people of one exam and their check-in status,
 * for a host of that exam only (T-69, P-70). The caller must be in the exam's hosts AND hold the
 * host role now. Anything else answers the same NOT_AUTHORIZED and is audited. A cancelled exam
 * returns no people. The answer carries exactly `assignees`, `window` and `cancelled`.
 */
// @rule R-API-057
export async function readHostView(
  rawCtx: unknown,
  eventPath: string,
  deps: AttendanceDeps,
): Promise<HostViewAnswer> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  try {
    return await withRetry(deps.runtime, (scope) => viewOnce(scope, ctx, ref, eventPath));
  } catch (error) {
    if (isRefusal(error)) await auditRefusal(deps, ctx, eventPath);
    throw error;
  }
}
