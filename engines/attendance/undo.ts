import { findWorkerSlot, settleWorkerSlot } from '../booking';
import type { TxScope } from '../booking';
import type { Ctx } from '../identity';
import { buildCheckin, parseCheckin } from './docs';
import { AttendanceError, recordInvalid } from './errors';
import { checkCtx, notAuthorized } from './guard';
import { loadEvent } from './load';
import { rederiveHostRun } from './undo-run';
import { checkInRan } from './no-check-in';
import { parseCheckinPath } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { writeTrail } from './trail';
import type { CheckinDoc, ConfirmationDoc } from './types';
import { CONFIRM_WINDOW_MS, CONTEST_WINDOW_MS, UNDO_GRACE_MS, UNDO_WINDOW_MS } from './types';
import { iso, nowMs } from './validate';
import { loadWindow } from './window';
import type { WindowDoc } from './window';

export interface UndoResult {
  readonly checkinPath: string;
  /** False when there was nothing to undo (a repeat call). */
  readonly undone: boolean;
}

type Target = 'assigned' | 'no_show' | 'unconfirmed';

/** Where the slot goes back to. After the close it goes where the close-out would have put it. */
function targetOf(prior: Target, w: WindowDoc, now: number): Target {
  if (prior !== 'assigned' || now < Date.parse(w.closesAt)) return prior;
  return checkInRan(w) ? 'no_show' : 'unconfirmed';
}

function requireSame(doc: CheckinDoc, unitId: string, id: string): void {
  if (doc.unitId !== unitId || `${doc.eventId}_${doc.personId}` !== id)
    throw recordInvalid('check-in');
}

/** The confirmation that may be undone now: the marking host's own, inside 10 s + 2 s grace. */
function undoable(doc: CheckinDoc, ctx: Ctx, now: number): ConfirmationDoc | undefined {
  const c = doc.confirmation;
  if (c === undefined) return undefined;
  if (doc.confirmedBy !== ctx.pid)
    throw notAuthorized('Only the host who marked this can undo it.');
  if (now >= Date.parse(c.at) + UNDO_WINDOW_MS + UNDO_GRACE_MS)
    throw new AttendanceError('UNDO_EXPIRED', 'This can no longer be undone.');
  return c;
}

async function trailUndone(
  scope: TxScope,
  ctx: Ctx,
  doc: CheckinDoc,
  at: { checkinPath: string; eventPath: string; confirmationId: string },
): Promise<void> {
  const { orgId } = parseCheckinPath(at.checkinPath);
  await writeTrail(scope, orgId, {
    actorId: ctx.pid,
    action: 'attendance.confirmUndone',
    target: at.checkinPath,
    subjectId: doc.personId,
    after: { personId: doc.personId, confirmationId: at.confirmationId },
    event: {
      type: 'attendance.confirmUndone',
      payload: {
        eventPath: at.eventPath,
        confirmationId: at.confirmationId,
        personId: doc.personId,
      },
    },
  });
}

async function restoreOnce(scope: TxScope, ctx: Ctx, checkinPath: string): Promise<UndoResult> {
  const { orgId, unitId, id } = parseCheckinPath(checkinPath);
  const raw = await scope.tx.get<unknown>(checkinPath);
  if (raw === undefined) return { checkinPath, undone: false };
  const doc = parseCheckin(raw);
  requireSame(doc, unitId, id);
  const now = nowMs(scope.now);
  const c = undoable(doc, ctx, now);
  if (c === undefined) return { checkinPath, undone: false };
  const eventPath = `orgs/${orgId}/units/${unitId}/events/${doc.eventId}`;
  const ref = { orgId, unitId, eventId: doc.eventId };
  const event = await loadEvent(scope.tx, ref, eventPath);
  const win = await loadWindow(scope.tx, ref, event, now);
  const slot = await findWorkerSlot(scope.tx, eventPath, doc.personId);
  if (slot === undefined || slot.state !== 'checked_in') throw recordInvalid('check-in');
  const after = await rederiveHostRun(scope, ref, win.doc, doc.personId, now);
  const to = targetOf(c.priorSlotState, after, now);
  await settleWorkerSlot(scope, slot, to, ctx.pid);
  await writeRestored(scope, {
    doc,
    to,
    same: to === c.priorSlotState,
    c: c.prior,
    now,
    checkinPath,
    eventPath,
    hostIds: event.hostIds,
    endsAt: event.endsAt,
  });
  await trailUndone(scope, ctx, doc, { checkinPath, eventPath, confirmationId: c.id });
  return { checkinPath, undone: true };
}

interface Restore {
  readonly doc: CheckinDoc;
  readonly to: Target;
  /** True when the slot goes back to the state it had before the confirmation. */
  readonly same: boolean;
  readonly c: CheckinDoc | null;
  readonly now: number;
  readonly checkinPath: string;
  readonly eventPath: string;
  readonly hostIds: readonly string[];
  readonly endsAt: number;
}

/** The record goes back exactly, unless the close happened meanwhile (then it is the close-out's). */
async function writeRestored(scope: TxScope, r: Restore): Promise<void> {
  const ref = {
    orgId: parseCheckinPath(r.checkinPath).orgId,
    unitId: r.doc.unitId,
    eventId: r.doc.eventId,
  };
  const at = iso(r.now);
  if (r.same) {
    if (r.c === null) scope.tx.delete(r.checkinPath);
    else scope.tx.set(r.checkinPath, { ...r.c, updatedAt: at });
    return;
  }
  const over =
    r.to === 'no_show'
      ? ({ status: 'no_check_in', at } as const)
      : ({ status: 'not_run', at } as const);
  scope.tx.set(
    r.checkinPath,
    buildCheckin(ref, r.doc.personId, r.hostIds, at, r.c ?? undefined, over),
  );
  if (r.to !== 'no_show') return;
  await writeTrail(scope, ref.orgId, {
    actorId: 'system',
    action: 'attendance.noShow',
    target: r.checkinPath,
    subjectId: r.doc.personId,
    after: { personId: r.doc.personId, status: 'no_check_in' },
    event: {
      type: 'attendance.noShow',
      payload: {
        path: r.checkinPath,
        eventPath: r.eventPath,
        personId: r.doc.personId,
        confirmUntil: iso(r.endsAt + CONFIRM_WINDOW_MS),
        contestUntil: iso(r.now + CONTEST_WINDOW_MS),
      },
    },
  });
}

/**
 * The host who marked someone present may undo it for 10 seconds by server time plus a 2-second
 * network grace (P-54, R-CHK-036). The record and the slot go back exactly (or to what the close
 * would have made of them if the window closed meanwhile), minutes included, and an open request
 * that the confirmation had closed as moot is open again. The worker's notice was held for 15
 * seconds and is dropped, so nobody is told (R-NOT-048). A repeat call changes nothing.
 */
// @rule R-CHK-036
export async function unconfirm(
  rawCtx: unknown,
  checkinPath: string,
  deps: AttendanceDeps,
): Promise<UndoResult> {
  const ctx = checkCtx(rawCtx);
  const { orgId, unitId } = parseCheckinPath(checkinPath);
  if (orgId !== ctx.orgId || !(ctx.units[unitId] ?? []).includes('host')) throw notAuthorized();
  return withRetry(deps.runtime, (scope) => restoreOnce(scope, ctx, checkinPath));
}
