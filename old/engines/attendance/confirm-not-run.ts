import { settleWorkerSlot } from '../booking';
import type { TxScope } from '../booking';
import type { Ctx } from '../identity';
import { buildCheckin } from './docs';
import { deciderRole, requireDecider } from './decider';
import { AttendanceError, invalidInput } from './errors';
import { checkCtx, notAuthorized } from './guard';
import { hostConfirm } from './host-confirm';
import { loadEvent } from './load';
import type { EventInfo } from './load';
import { checkinPathOf, parseEventPath, unitPathOf } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { loadCheckin, requireAssigned } from './slot';
import { writeTrail } from './trail';
import {
  CONFIRM_REASONS,
  CONFIRM_WINDOW_MS,
  CONTEST_WINDOW_MS,
  CORRECTION_REASONS,
  MAX_PEOPLE_PER_CALL,
} from './types';
import { iso, nowMs, requireId, requireOneOf } from './validate';
import { loadWindow } from './window';

export type NotRunOutcome = 'present' | 'not_here' | 'not_present';
const OUTCOMES: readonly NotRunOutcome[] = ['present', 'not_here', 'not_present'];

interface Run {
  readonly ctx: Ctx;
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly event: EventInfo;
  readonly outcome: NotRunOutcome;
  readonly reason: string;
  readonly now: number;
  readonly closesAt: number;
}

function cleanPeople(raw: unknown): string[] {
  const list = Array.isArray(raw) ? Array.from(raw as unknown[]) : [];
  if (list.length < 1 || list.length > MAX_PEOPLE_PER_CALL)
    throw invalidInput(`Give 1 to ${MAX_PEOPLE_PER_CALL} people.`);
  return [...new Set(list.map((p) => requireId(p, 'person')))];
}

/** A host who says someone was not there changes nothing: the item goes to the coordinator (T-69). */
async function notHere(scope: TxScope, r: Run, pid: string): Promise<void> {
  const target = checkinPathOf(r.ref, pid);
  await requireAssigned(scope.tx, r.eventPath, pid);
  await writeTrail(scope, r.ref.orgId, {
    actorId: r.ctx.pid,
    action: 'attendance.notHereReported',
    target,
    subjectId: pid,
    reason: r.reason,
    after: { personId: pid, eventPath: r.eventPath },
    event: { type: 'attendance.notHereReported', payload: { eventPath: r.eventPath } },
  });
}

/** A coordinator decides one not-run record: `present` or `not_present` (P-57, R-CHK-034). */
async function adminDecide(scope: TxScope, r: Run, pid: string): Promise<void> {
  const unitPath = unitPathOf(r.ref);
  await requireDecider(scope.tx, r.ctx, unitPath, deciderRole(r.ctx, unitPath), [
    pid,
    ...r.event.hostIds,
  ]);
  const slot = await requireAssigned(scope.tx, r.eventPath, pid);
  const existing = await loadCheckin(scope.tx, r.ref, pid);
  if (slot.state !== 'unconfirmed' || existing?.status !== 'not_run')
    throw new AttendanceError('NOT_CONTESTABLE', 'This record is not waiting for confirmation.');
  const at = iso(r.now);
  const present = r.outcome === 'present';
  await settleWorkerSlot(scope, slot, present ? 'checked_in' : 'no_show', r.ctx.pid);
  const over = present
    ? ({ status: 'present', method: 'admin_confirm', at, late: null } as const)
    : ({ status: 'no_check_in', at } as const);
  const target = checkinPathOf(r.ref, pid);
  scope.tx.set(target, buildCheckin(r.ref, pid, r.event.hostIds, at, existing, over));
  const type = present ? 'attendance.checkedIn' : 'attendance.noShow';
  const payload = present
    ? { path: target, eventPath: r.eventPath, personId: pid, method: 'admin_confirm' }
    : {
        path: target,
        eventPath: r.eventPath,
        personId: pid,
        confirmUntil: at,
        contestUntil: iso(r.now + CONTEST_WINDOW_MS),
      };
  await writeTrail(scope, r.ref.orgId, {
    actorId: r.ctx.pid,
    action: present ? 'attendance.notRunConfirmed' : 'attendance.notRunNotPresent',
    target,
    subjectId: pid,
    reason: r.reason,
    after: { personId: pid, status: over.status },
    event: { type, payload },
  });
}

/**
 * Settles an event where check-in did not run (P-57, R-CHK-034). Hosts of the event, until 24
 * hours after the end: `present` (same as Mark present, with its undo) or `not_here`, which
 * records the answer and sends the item to the coordinator without changing anything (T-69).
 * Unit admins who are neither the worker nor a host, until 21 days after the close: `present`
 * (method `admin_confirm`) or `not_present` (no-show with the normal notice). Nothing ever
 * becomes a no-show by itself.
 */
// @rule R-CHK-034
export async function confirmNotRun(
  rawCtx: unknown,
  eventPath: string,
  personIds: unknown,
  outcome: unknown,
  reasonCode: unknown,
  deps: AttendanceDeps,
): Promise<void> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  const people = cleanPeople(personIds);
  const out = requireOneOf(OUTCOMES, outcome, 'outcome');
  const isHost = (ctx.units[ref.unitId] ?? []).includes('host');
  if (isHost && out !== 'not_present') {
    const reason = requireOneOf(CONFIRM_REASONS, reasonCode, 'reason');
    if (out === 'present') await hostConfirm(ctx, eventPath, people, reason, deps);
    else await hostSays(ctx, eventPath, people, reason, deps);
    return;
  }
  if (out === 'not_here') throw notAuthorized();
  const reason = requireOneOf(CORRECTION_REASONS, reasonCode, 'reason');
  await withRetry(deps.runtime, async (scope) => {
    const now = nowMs(scope.now);
    const event = await loadEvent(scope.tx, ref, eventPath);
    const closesAt = Date.parse((await loadWindow(scope.tx, ref, event, now)).doc.closesAt);
    if (now >= closesAt + CONTEST_WINDOW_MS)
      throw new AttendanceError('WINDOW_CLOSED', 'It is too late to confirm this.');
    const run = { ctx, ref, eventPath, event, outcome: out, reason, now, closesAt };
    for (const pid of people) await adminDecide(scope, run, pid);
  });
}

async function hostSays(
  ctx: Ctx,
  eventPath: string,
  people: readonly string[],
  reason: string,
  deps: AttendanceDeps,
): Promise<void> {
  const ref = parseEventPath(eventPath);
  await withRetry(deps.runtime, async (scope) => {
    const now = nowMs(scope.now);
    const event = await loadEvent(scope.tx, ref, eventPath);
    if (!event.hostIds.includes(ctx.pid)) throw notAuthorized('This is not your event.');
    if (people.includes(ctx.pid)) throw notAuthorized('You cannot answer for yourself.');
    if (now >= event.endsAt + CONFIRM_WINDOW_MS)
      throw new AttendanceError('WINDOW_CLOSED', 'It is too late to confirm this.');
    const closesAt = Date.parse((await loadWindow(scope.tx, ref, event, now)).doc.closesAt);
    const run = { ctx, ref, eventPath, event, outcome: 'not_here', reason, now, closesAt } as const;
    for (const pid of people) await notHere(scope, run, pid);
  });
}
