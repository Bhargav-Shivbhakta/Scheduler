import { settleWorkerSlot } from '../booking';
import type { TxScope } from '../booking';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { matchesCode } from './code';
import { buildCheckin } from './docs';
import { codeInvalid, invalidInput } from './errors';
import { checkCtx } from './guard';
import { loadKeys } from './keys';
import { loadEvent } from './load';
import { lateOf } from './late';
import { checkinPathOf, parseEventPath, unitPathOf } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps, CodeKeys } from './ports';
import { takeAttempt } from './rate-limit';
import { withRetry } from './retry';
import { loadWindow, requireOpen } from './window';
import { loadCheckin, requireAssigned } from './slot';
import { writeTrail } from './trail';
import type { CheckinDoc, CheckinMethod, CheckinStatus } from './types';
import { CODE_DIGITS } from './types';
import { iso, nowMs } from './validate';

export interface CheckinResult {
  readonly checkinPath: string;
  readonly status: CheckinStatus;
  readonly method: CheckinMethod | null;
  readonly at: string | null;
  /** True when the worker was already checked in and nothing changed. */
  readonly existing: boolean;
}

const DIGITS = new RegExp(`^\\d{${CODE_DIGITS}}$`);

export const resultOf = (path: string, d: CheckinDoc, existing: boolean): CheckinResult => ({
  checkinPath: path,
  status: d.status,
  method: d.method,
  at: d.at,
  existing,
});

interface Attempt {
  readonly ctx: Ctx;
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly code: string;
  readonly keys: CodeKeys;
}

async function checkInOnce(scope: TxScope, a: Attempt): Promise<CheckinResult> {
  const { ctx, ref, eventPath } = a;
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  if (event.status !== 'locked') throw codeInvalid();
  const win = await loadWindow(scope.tx, ref, event, now);
  requireOpen(win.doc, now);
  const slot = await requireAssigned(scope.tx, eventPath, ctx.pid);
  const target = checkinPathOf(ref, ctx.pid);
  const existing = await loadCheckin(scope.tx, ref, ctx.pid);
  if (slot.state === 'checked_in' && existing?.status === 'present')
    return resultOf(target, existing, true);
  if (slot.state !== 'assigned' || !DIGITS.test(a.code)) throw codeInvalid();
  if (!matchesCode(a.keys, ref.eventId, ctx.pid, now, a.code)) throw codeInvalid();
  await settleWorkerSlot(scope, slot, 'checked_in', ctx.pid);
  const at = iso(now);
  const late = lateOf(win.doc, event.startsAt, now);
  const over = { status: 'present', method: 'code', at, late } as const;
  const doc = buildCheckin(ref, ctx.pid, event.hostIds, at, existing, over);
  scope.tx.set(target, doc);
  await writeTrail(scope, ref.orgId, {
    actorId: ctx.pid,
    action: 'attendance.checkedIn',
    target,
    subjectId: ctx.pid,
    after: { personId: ctx.pid, status: 'present', method: 'code' },
    event: {
      type: 'attendance.checkedIn',
      payload: { path: target, eventPath, personId: ctx.pid, method: 'code' },
    },
  });
  return resultOf(target, doc, false);
}

/**
 * A worker enters or scans their own code (flow 7). It works only for the caller's own slot,
 * only inside the check-in window, and only for the current code or the last one for 10 seconds. It stores `late` (R-CHK-035; the audit entry leaves it out, L16-4).
 * Attempts are counted on the server (5 a minute). The code is compared in constant time and
 * is never stored, logged or put in an error. Success writes the check-in, moves the slot to
 * `checked_in` through Booking, audits it and emits `attendance.checkedIn`, in one transaction.
 * A second call changes nothing and returns the first check-in (R-CHK-013).
 */
// @rule R-CHK-030
// @rule R-CHK-011
// @rule R-CHK-012
// @rule R-CHK-013
// @rule R-CHK-017
export async function checkIn(
  rawCtx: unknown,
  eventPath: string,
  code: unknown,
  deps: AttendanceDeps,
): Promise<CheckinResult> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  requireRole(ctx, unitPathOf(ref), 'worker');
  if (typeof code !== 'string') throw invalidInput('The code must be text.');
  const keys = await loadKeys(deps);
  await takeAttempt(deps.runtime, ctx.orgId, ctx.pid);
  return withRetry(deps.runtime, (scope) =>
    checkInOnce(scope, { ctx, ref, eventPath, code, keys }),
  );
}
