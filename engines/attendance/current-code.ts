import type { TxScope } from '../booking';
import { requireHostOf } from '../identity';
import type { Ctx } from '../identity';
import { codeFor, qrPayloadOf, windowOf } from './code';
import { AttendanceError, codeInvalid } from './errors';
import { buildCheckin } from './docs';
import { checkCtx, notAuthorized } from './guard';
import { loadKeys } from './keys';
import { loadEvent } from './load';
import { checkinPathOf, parseEventPath } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps, CodeKeys } from './ports';
import { withRetry } from './retry';
import { loadWindow, requireOpen, windowPathOf } from './window';
import { loadCheckin, requireAssigned } from './slot';
import { writeTrail } from './trail';
import { CODE_WINDOW_MS } from './types';
import { iso, nowMs, requireId } from './validate';

export interface CodeView {
  /** The 6 digits the worker types. Show it to the worker in person; never log it. */
  readonly code: string;
  /** The QR payload: this code and the event ID, never the worker's ID. */
  readonly qr: string;
  /** When this code stops being the current one (UTC). */
  readonly validUntil: string;
}

interface View {
  readonly ctx: Ctx;
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly pid: string;
  readonly keys: CodeKeys;
}

/** The refusal carries when the person checked in (host-facing only, Legal L19-12). */
// @rule R-API-053
async function alreadyIn(scope: TxScope, ref: EventRef, pid: string): Promise<AttendanceError> {
  const at = (await loadCheckin(scope.tx, ref, pid))?.at;
  const details = typeof at === 'string' ? { at } : undefined;
  return new AttendanceError('ALREADY_CHECKED_IN', 'This person is already checked in.', details);
}

async function viewOnce(scope: TxScope, v: View): Promise<CodeView> {
  const { ctx, ref, eventPath, pid } = v;
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  requireHostOf(ctx, { path: eventPath, hostIds: event.hostIds });
  if (pid === ctx.pid) throw notAuthorized('You cannot ask for your own code.');
  if (event.status !== 'locked') throw codeInvalid();
  const loaded = await loadWindow(scope.tx, ref, event, now);
  requireOpen(loaded.doc, now);
  const slot = await requireAssigned(scope.tx, eventPath, pid);
  if (slot.state === 'checked_in') throw await alreadyIn(scope, ref, pid);
  if (slot.state !== 'assigned')
    throw new AttendanceError('NOT_ASSIGNED', 'This person holds no slot in this event.');
  const target = checkinPathOf(ref, pid);
  if ((await loadCheckin(scope.tx, ref, pid)) === undefined) {
    const first = { firstCodeShownAt: iso(now) };
    scope.tx.set(target, buildCheckin(ref, pid, event.hostIds, iso(now), undefined, first));
  }
  if (loaded.doc.firstCodeShownAt === null)
    scope.tx.set(windowPathOf(ref), {
      ...loaded.doc,
      firstCodeShownAt: iso(now),
      updatedAt: iso(now),
    });
  await writeTrail(scope, ref.orgId, {
    actorId: ctx.pid,
    action: 'attendance.codeViewed',
    target,
    subjectId: pid,
    after: { personId: pid },
  });
  const window = windowOf(now);
  const code = codeFor(v.keys.current, ref.eventId, pid, window);
  const validUntil = iso((window + 1) * CODE_WINDOW_MS);
  return { code, qr: qrPayloadOf(ref.eventId, code), validUntil };
}

/**
 * A host taps one assigned worker's name and sees that worker's code (flow 7). Only the event's
 * own hosts may ask, from 15 minutes before the start until the window closes (start + 10 min,
 * once extended start + 20, never past the end; the server decides, P-56), and only for a
 * worker who holds a slot and has not checked in. The first view stamps `firstCodeShownAt` on the
 * worker's record and, for the first view of the event, on the event's window; every
 * view is audited (a code is never part of the entry). A worker cannot ask for their own code.
 */
// @rule R-CHK-030
// @rule R-CHK-003
// @rule R-CHK-010
export async function currentCode(
  rawCtx: unknown,
  eventPath: string,
  personId: string,
  deps: AttendanceDeps,
): Promise<CodeView> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  const pid = requireId(personId, 'person');
  const keys = await loadKeys(deps);
  return withRetry(deps.runtime, (scope) => viewOnce(scope, { ctx, ref, eventPath, pid, keys }));
}
