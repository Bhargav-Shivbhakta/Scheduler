import { setCheckInClose } from '../booking';
import type { TxScope } from '../booking';
import { requireHostOf } from '../identity';
import type { Ctx } from '../identity';
import { AttendanceError } from './errors';
import { checkCtx } from './guard';
import { loadEvent } from './load';
import { parseEventPath } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { writeTrail } from './trail';
import { CHECKIN_EXTENSION_MIN, CHECKIN_CLOSE_AFTER_MIN, MINUTE_MS } from './types';
import { iso, nowMs } from './validate';
import { loadWindow, requireOpen, windowPathOf } from './window';
import { viewOf } from './window-view';
import type { WindowView } from './window-view';

/**
 * The one extension (P-56): any host of the event, only while check-in is open, once per event
 * whichever co-host asks. The window then closes at `min(start + 20 min, end)`; if it already
 * closes at the end, `EXTENSION_NOT_POSSIBLE`. A second call gets `ALREADY_EXTENDED` with the
 * current window and changes nothing. One transaction updates the window document and
 * `checkInClosesAt` on every slot of the event, audits and emits `attendance.windowExtended`.
 */
// @rule R-CHK-031
export async function extendWindow(
  rawCtx: unknown,
  eventPath: string,
  deps: AttendanceDeps,
): Promise<WindowView> {
  const ctx = checkCtx(rawCtx);
  parseEventPath(eventPath);
  return withRetry(deps.runtime, (scope) => extendOnce(scope, ctx, eventPath));
}

async function extendOnce(scope: TxScope, ctx: Ctx, eventPath: string): Promise<WindowView> {
  const ref = parseEventPath(eventPath);
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  requireHostOf(ctx, { path: eventPath, hostIds: event.hostIds });
  const { doc } = await loadWindow(scope.tx, ref, event, now);
  if (doc.extended)
    throw new AttendanceError('ALREADY_EXTENDED', 'Check-in was already extended.', {
      opensAt: doc.opensAt,
      closesAt: doc.closesAt,
      extended: true,
      serverNow: iso(now),
    });
  requireOpen(doc, now);
  const closes = Math.min(
    event.startsAt + (CHECKIN_CLOSE_AFTER_MIN + CHECKIN_EXTENSION_MIN) * MINUTE_MS,
    event.endsAt,
  );
  if (closes <= Date.parse(doc.closesAt))
    throw new AttendanceError('EXTENSION_NOT_POSSIBLE', 'Check-in cannot be extended.');
  const next = { ...doc, closesAt: iso(closes), extended: true, extendedAt: iso(now) };
  scope.tx.set(windowPathOf(ref), { ...next, updatedAt: iso(now) });
  await setCheckInClose(scope.tx, eventPath, next.closesAt, scope.now);
  await writeTrail(scope, ref.orgId, {
    actorId: ctx.pid,
    action: 'attendance.windowExtended',
    target: windowPathOf(ref),
    subjectId: ctx.pid,
    after: { eventPath, closesAt: next.closesAt },
    event: { type: 'attendance.windowExtended', payload: { eventPath } },
  });
  return viewOf(next, event.endsAt, now, true);
}
