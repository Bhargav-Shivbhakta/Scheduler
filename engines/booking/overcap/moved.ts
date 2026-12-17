import { removeWork } from '../../hours';
import type { Env, PersonState } from '../load';
import { requestPathOf } from '../paths';
import type { TxScope } from '../ports';
import type { BookedSlot } from '../types';
import { iso } from '../validate';
import { countedPending, withPending } from './booking-doc';
import { SYSTEM } from './end';
import { pendingRef } from './create';
import { previewFor } from './plan';
import { trailRequest } from './trail';
import { windowFor } from './timing';
import type { RequestDoc } from './types';

/**
 * An admin move put a kept assignee over the soft limit: instead of releasing at once, the slot is
 * kept and a request is created that waits for the WORKER first (R-HRS-052): `awaiting_worker`,
 * `workerConfirmed: false`, and no code path here ever sets the confirmation. The slot's work leaves
 * the ledger (so it is not counted twice) and the assignment moves to the worker's pending
 * references until they Keep (confirm) or Release (or the time runs out and it is released with
 * `hours_limit`). Returns false, writing nothing, when no request is possible (switch off, under 60
 * minutes to the expiry, another request open that week, or an approval that could never succeed);
 * the caller then releases as before.
 */
// @rule R-HRS-052
export async function startMovedRequest(
  scope: TxScope,
  env: Env,
  p: PersonState,
  booked: BookedSlot,
  now: number,
): Promise<boolean> {
  const window = windowFor(now, env.event.startsAt);
  const free = env.overCapEnabled && window !== null && !openThatWeek(p, now);
  if (!free) return false;
  const preview = await previewFor(scope, env, p, window.expiresAt);
  if (!preview.ok) return false;
  const doc = awaiting(env, p, window, now, preview.weekKey);
  const path = requestPathOf(env.unitPath, scope.newId());
  const ref = pendingRef(env, doc, path, 'event_moved');
  const base = {
    ...p.booking,
    assignments: p.booking.assignments.filter((a) => a.slotPath !== env.slotPath),
  };
  scope.tx.set(p.bookingPath, withPending(base, ref, now, SYSTEM));
  scope.tx.set(path, doc);
  const deps = { ...scope, actorId: SYSTEM };
  await removeWork(scope.tx, p.personPath, env.slotPath, booked.startsAt, deps);
  const extra = { weekKey: doc.weekKey, expiresAt: doc.expiresAt };
  const t = { actorId: SYSTEM, name: 'awaitingWorker', requestPath: path, request: doc, extra };
  await trailRequest(scope, env.ref.orgId, t);
  return true;
}

const openThatWeek = (p: PersonState, now: number): boolean =>
  countedPending(p.booking, now).some((r) => r.weekKey === p.weekKey);

function awaiting(
  env: Env,
  p: PersonState,
  w: { expiresAt: number; reminderAt: number },
  now: number,
  weekKey: string,
): RequestDoc {
  return {
    personId: p.pid,
    slotPath: env.slotPath,
    unitId: env.ref.unitId,
    eventId: env.ref.eventId,
    weekKey,
    requestedMinutes: env.slot.creditMinutes,
    origin: 'event_moved',
    reasonCode: 'event_moved',
    state: 'awaiting_worker',
    workerConfirmed: false,
    confirmedMaxGradingMinutes: null,
    confirmationTextVersion: null,
    otherCampusJob: null,
    coordinatorConfirmed: false,
    coordinatorTextVersion: null,
    createdAt: iso(now),
    expiresAt: iso(w.expiresAt),
    reminderAt: iso(w.reminderAt),
    reminderSent: false,
    decidedBy: null,
    decidedAt: null,
    endReason: null,
    approvedAt: null,
    version: 1,
  };
}
