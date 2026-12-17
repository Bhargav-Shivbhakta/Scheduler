import { settleWorkerSlot } from '../booking';
import type { BookingRuntime, TxScope } from '../booking';
import { buildCheckin } from './docs';
import { loadEvent } from './load';
import type { EventInfo } from './load';
import { checkinPathOf, parseEventPath } from './paths';
import type { EventRef } from './paths';
import { withRetry } from './retry';
import { findSlot, loadCheckin } from './slot';
import { writeTrail } from './trail';
import { CONFIRM_WINDOW_MS, CONTEST_WINDOW_MS } from './types';
import { iso, nowMs, requireId } from './validate';
import { loadWindow, windowPathOf } from './window';
import type { LoadedWindow, WindowDoc } from './window';

/**
 * `stuck` is a row the sweep will see again and can never finish (the booking record does not
 * match the slot, or the record is settled while the slot is still `assigned`); the job counts it
 * toward the blocked flag (T-50). `skipped` is a plain no-op that leaves the sweep for good or
 * for now (not yet due, or the slot already moved on).
 */
export type CloseOutResult = 'recorded' | 'skipped' | 'stuck';

/** Check-in ran when a code was shown or the host marked someone present inside the window. */
// @rule R-CHK-033
export const checkInRan = (w: WindowDoc): boolean =>
  w.firstCodeShownAt !== null || w.firstHostConfirmAt !== null;

/**
 * The first close-out of an event settles its window: `closed` when check-in ran, `not_run` when
 * it did not (P-57). It writes the window and emits the event-level events once, in the
 * transaction that flips the state (R-CHK-034, R-CHK-042).
 */
async function settleWindow(
  scope: TxScope,
  ref: EventRef,
  eventPath: string,
  win: LoadedWindow,
  now: number,
): Promise<WindowDoc> {
  if (win.doc.state !== 'open') return win.doc;
  const ran = checkInRan(win.doc);
  const next: WindowDoc = { ...win.doc, state: ran ? 'closed' : 'not_run', updatedAt: iso(now) };
  scope.tx.set(windowPathOf(ref), next);
  const markOnly = ran && win.doc.firstCodeShownAt === null;
  const type = ran ? (markOnly ? 'attendance.markOnlyRun' : null) : 'attendance.notRun';
  if (type !== null)
    await writeTrail(scope, ref.orgId, {
      actorId: 'system',
      action: type,
      target: windowPathOf(ref),
      subjectId: ref.eventId,
      after: { eventPath, state: next.state },
      event: { type, payload: { eventPath } },
    });
  return next;
}

async function recordNotRun(scope: TxScope, c: Ctx, pid: string): Promise<void> {
  const { ref, event, slot, existing, now } = c;
  await settleWorkerSlot(scope, slot, 'unconfirmed', 'system');
  const target = checkinPathOf(ref, pid);
  const over = { status: 'not_run', at: iso(now) } as const;
  scope.tx.set(target, buildCheckin(ref, pid, event.hostIds, iso(now), existing, over));
}

async function recordMissing(scope: TxScope, c: Ctx, pid: string): Promise<void> {
  const { ref, event, slot, existing, now } = c;
  await settleWorkerSlot(scope, slot, 'no_show', 'system');
  const at = iso(now);
  const target = checkinPathOf(ref, pid);
  const over = { status: 'no_check_in', at } as const;
  scope.tx.set(target, buildCheckin(ref, pid, event.hostIds, at, existing, over));
  await writeTrail(scope, ref.orgId, {
    actorId: 'system',
    action: 'attendance.noShow',
    target,
    subjectId: pid,
    after: { personId: pid, status: 'no_check_in' },
    event: {
      type: 'attendance.noShow',
      payload: {
        path: target,
        eventPath: c.eventPath,
        personId: pid,
        confirmUntil: iso(event.endsAt + CONFIRM_WINDOW_MS),
        contestUntil: iso(now + CONTEST_WINDOW_MS),
      },
    },
  });
}

interface Ctx {
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly event: EventInfo;
  readonly slot: NonNullable<Awaited<ReturnType<typeof findSlot>>>;
  readonly existing: Awaited<ReturnType<typeof loadCheckin>>;
  readonly now: number;
}

async function recordOnce(scope: TxScope, eventPath: string, pid: string): Promise<CloseOutResult> {
  const ref = parseEventPath(eventPath);
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  const win = await loadWindow(scope.tx, ref, event, now);
  if (now < Date.parse(win.doc.closesAt)) return 'skipped';
  const slot = await findSlot(scope.tx, eventPath, pid);
  const existing = await loadCheckin(scope.tx, ref, pid);
  const settled = ['present', 'no_check_in', 'not_run'].includes(existing?.status ?? '');
  if (slot === undefined || (slot.state === 'assigned' && settled)) return 'stuck';
  if (slot.state !== 'assigned') return 'skipped';
  const state = (await settleWindow(scope, ref, eventPath, win, now)).state;
  const c = { ref, eventPath, event, slot, existing, now };
  await (state === 'not_run' ? recordNotRun(scope, c, pid) : recordMissing(scope, c, pid));
  return 'recorded';
}

/**
 * Closes out one worker of an event whose check-in window has closed, in one transaction. When
 * check-in ran, the worker is recorded as "No check-in recorded", the slot moves to `no_show`
 * and the minutes leave the week (P-52). When it did not run, the record becomes `not_run`, the
 * slot `unconfirmed`, the minutes stay, and nobody is recorded as missing (P-57). It does
 * nothing for anyone already present or recorded, so a rerun changes nothing twice
 * (R-CHK-033). It never touches eligibility, claim order, holds, removal or hiring.
 */
// @rule R-CHK-033
// @rule R-CHK-034
// @rule R-CHK-019
export async function recordNoCheckIn(
  runtime: BookingRuntime,
  eventPath: string,
  personId: string,
): Promise<CloseOutResult> {
  parseEventPath(eventPath);
  const pid = requireId(personId, 'person');
  return withRetry(runtime, (scope) => recordOnce(scope, eventPath, pid));
}
