import { checkWalkIn, settleWorkerSlot } from '../booking';
import type { TxScope } from '../booking';
import { requireHostOf } from '../identity';
import type { Ctx } from '../identity';
import { buildCheckin } from './docs';
import { AttendanceError, invalidInput, recordInvalid } from './errors';
import { checkCtx } from './guard';
import { loadEvent } from './load';
import type { EventInfo } from './load';
import { checkinPathOf, parseEventPath } from './paths';
import type { EventRef } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { loadCheckin, requireAssigned } from './slot';
import {
  newSubstitution,
  substitutionIdOf,
  substitutionPathOf,
  walkInLockPathOf,
} from './substitution';
import { askToConfirm } from './walk-in-confirm';
import { writeTrail } from './trail';
import { iso, nowMs, requireId } from './validate';
import { loadWindow, phaseOf } from './window';

/** The only keys a request may carry: no RedID, ID type, number or method exists (P-59, R-CHK-037). */
const KEYS = ['absentPersonId', 'attested', 'eventPath', 'walkInPersonId'];

export interface SubstituteInput {
  readonly eventPath: string;
  readonly absentPersonId: string;
  readonly walkInPersonId: string;
  /** The host checked an SDSU ID card or other photo ID in person (never typed or stored). */
  readonly attested: true;
}

export interface RequestResult {
  readonly substitutionPath: string;
}

/** Exactly the four keys, copied once; anything else is RECORD_INVALID (checklist 3). */
function cleanInput(raw: unknown): SubstituteInput {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw invalidInput('The request is not valid.');
  const copy = { ...(raw as Record<string, unknown>) };
  const keys = Object.keys(copy).sort();
  if (keys.length !== KEYS.length || keys.some((k, i) => k !== KEYS[i]))
    throw recordInvalid('walk-in request');
  if (copy['attested'] !== true) throw invalidInput('Confirm that you checked the ID in person.');
  return {
    eventPath: copy['eventPath'] as string,
    absentPersonId: requireId(copy['absentPersonId'], 'replaced person'),
    walkInPersonId: requireId(copy['walkInPersonId'], 'walk-in'),
    attested: true,
  };
}

interface Refused {
  readonly refused: true;
}

/**
 * The refusal reason goes into the server audit entry only, and the event carries no reason at
 * all (L16-1, R-CHK-043). The coordinator gets a content-free notice (the Needs attention item is designed, T2-015).
 */
// @rule R-CHK-043
async function refuse(scope: TxScope, ctx: Ctx, ref: EventRef, reason: string): Promise<Refused> {
  const target = `orgs/${ref.orgId}/units/${ref.unitId}/events/${ref.eventId}`;
  await writeTrail(scope, ref.orgId, {
    actorId: ctx.pid,
    action: 'attendance.walkInRefused',
    target,
    subjectId: ctx.pid,
    reason,
    after: { eventPath: `orgs/${ref.orgId}/units/${ref.unitId}/events/${ref.eventId}` },
    event: {
      type: 'attendance.walkInRefused',
      payload: { eventPath: `orgs/${ref.orgId}/units/${ref.unitId}/events/${ref.eventId}` },
    },
  });
  return { refused: true };
}

async function requestOnce(
  scope: TxScope,
  ctx: Ctx,
  input: SubstituteInput,
): Promise<RequestResult | Refused> {
  const { eventPath, absentPersonId: absent, walkInPersonId: walkIn } = input;
  const ref = parseEventPath(eventPath);
  const now = nowMs(scope.now);
  const event = await loadEvent(scope.tx, ref, eventPath);
  requireHostOf(ctx, { path: eventPath, hostIds: event.hostIds });
  const win = (await loadWindow(scope.tx, ref, event, now)).doc;
  if (phaseOf(win, now) === 'before' || now >= event.endsAt || event.status !== 'locked')
    throw new AttendanceError('WINDOW_CLOSED', 'A walk-in can be recorded while the event runs.');
  const slot = await requireAssigned(scope.tx, eventPath, absent);
  if (!['assigned', 'no_show', 'unconfirmed'].includes(slot.state) || absent === walkIn)
    throw new AttendanceError('NOT_ASSIGNED', 'This person cannot be replaced.');
  const id = substitutionIdOf(ref.eventId, slot.slotPath.split('/').pop() as string);
  const subPath = substitutionPathOf(ref, id);
  const lock = walkInLockPathOf(ref, walkIn);
  if (
    (await scope.tx.get<unknown>(subPath)) !== undefined ||
    (await scope.tx.get<unknown>(lock)) !== undefined
  )
    throw new AttendanceError(
      'SUBSTITUTION_EXISTS',
      'A walk-in is already recorded for this shift.',
    );
  const verdict = await checkWalkIn(scope, slot.slotPath, walkIn);
  if (!verdict.ok) return refuse(scope, ctx, ref, verdict.reason);
  const expiresAt = await writePending(scope, { ref, event, slot, subPath, lock, now }, ctx, input);
  if (!verdict.confirmed) await askToConfirm(scope, ref, { personId: walkIn, expiresAt }, ctx.pid);
  return { substitutionPath: subPath };
}

interface Pending {
  readonly ref: EventRef;
  readonly event: EventInfo;
  readonly slot: Awaited<ReturnType<typeof requireAssigned>>;
  readonly subPath: string;
  readonly lock: string;
  readonly now: number;
}

async function writePending(
  scope: TxScope,
  p: Pending,
  ctx: Ctx,
  i: SubstituteInput,
): Promise<string> {
  const at = iso(p.now);
  const doc = newSubstitution(
    { ref: p.ref, slotPath: p.slot.slotPath, now: p.now },
    { requestedBy: ctx.pid, absentPersonId: i.absentPersonId, walkInPersonId: i.walkInPersonId },
  );
  scope.tx.set(p.subPath, doc);
  scope.tx.set(p.lock, { substitutionPath: p.subPath, updatedAt: at });
  await settleWorkerSlot(scope, p.slot, 'unconfirmed', ctx.pid);
  const target = checkinPathOf(p.ref, i.absentPersonId);
  const existing = await loadCheckin(scope.tx, p.ref, i.absentPersonId);
  const over = { status: 'substitute_pending', at } as const;
  scope.tx.set(target, buildCheckin(p.ref, i.absentPersonId, p.event.hostIds, at, existing, over));
  await writeTrail(scope, p.ref.orgId, {
    actorId: ctx.pid,
    action: 'attendance.walkInRequested',
    target: p.subPath,
    subjectId: i.absentPersonId,
    after: { personId: i.absentPersonId, walkInId: i.walkInPersonId, expiresAt: doc.expiresAt },
    event: {
      type: 'attendance.walkInRequested',
      payload: {
        path: p.subPath,
        eventPath: i.eventPath,
        personId: i.absentPersonId,
        expiresAt: doc.expiresAt,
      },
    },
  });
  return doc.expiresAt;
}

/**
 * The host of the event records a walk-in who worked in place of an absent worker (P-59). Only
 * four keys are accepted and `attested` must be true: the host checked an SDSU ID card or other
 * photo ID in person, and no ID number is ever typed, stored or logged (R-CHK-037). One
 * transaction runs the walk-in's full eligibility (R-CHK-038), creates the pending substitution
 * (24 hours), moves the slot to `unconfirmed` and the original's record to `substitute_pending`;
 * the minutes stay with the original until a coordinator decides. A failed eligibility changes
 * nothing, the host gets `WALKIN_NOT_ELIGIBLE` with no reason (R-CHK-043), and the coordinator
 * is told. One substitution per slot, one pending per walk-in.
 */
// @rule R-CHK-037
// @rule R-CHK-038
export async function requestSubstitute(
  rawCtx: unknown,
  rawInput: unknown,
  deps: AttendanceDeps,
): Promise<RequestResult> {
  const ctx = checkCtx(rawCtx);
  const input = cleanInput(rawInput);
  parseEventPath(input.eventPath);
  const out = await withRetry(deps.runtime, (scope) => requestOnce(scope, ctx, input));
  if ('refused' in out)
    throw new AttendanceError(
      'WALKIN_NOT_ELIGIBLE',
      'This walk-in cannot be recorded for this shift.',
    );
  return out;
}
