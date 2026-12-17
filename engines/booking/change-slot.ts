import { keptWaiting } from './overcap/booking-doc';
import { checkEligibility, weekKeyFor } from '../rules';
import type { Eligibility } from '../rules';
import { eligibilityInput } from './eligibility';
import { viaRules } from './errors';
import { loadEnv, loadPerson } from './load';
import type { Env, PersonState } from './load';
import type { TxScope } from './ports';
import { releaseAssignment } from './release-assignment';
import { noteReleasedByChange } from './released-by-change';
import { cancelSlot } from './cancel-slot';
import { keepAndMove } from './change-keep';
import { startMovedRequest } from './overcap/moved';
import { voidRequest } from './overcap/void';
import { keepCheckedIn } from './kept-checked-in';
import { assigneeOf, bookedOf, isTaken, noticeOf } from './held';
import type { SlotOutcome } from './held';
import type { PendingRef } from './overcap/types';
import type { BookedSlot, ReleaseReason } from './types';
import { NO_CLAIM_CAPS } from './no-caps';
import { requestPathOf } from './paths';
import { nowMs } from './validate';

const SYSTEM = 'system';

/**
 * Why the worker no longer fits, as a fixed reason code, or null when they still do. The weekly
 * and daily claim caps limit new claims only: `recheck` turns them off (T-35, T-37).
 */
function lostBecause(v: Eligibility): ReleaseReason | null {
  if (v.ok) return v.needsOverCapRequest ? 'hours_limit' : null;
  if (v.reason === 'HOUR_CAP_HARD') return 'hours_limit';
  return v.reason === 'TIME_CONFLICT' ? 'time_conflict' : 'eligibility_lost';
}

/**
 * The claim checks again, for a worker who already holds the slot: the slot is treated as open and
 * not yet theirs, and when it stays in the same ledger week its old minutes leave the week's work.
 * Surveys never matter here (they only block new claims).
 */
// @rule R-EXM-036
// @rule R-EXM-039
function recheck(env: Env, p: PersonState, booked: BookedSlot, now: number): Eligibility {
  const { timeZone, orgPolicy } = env;
  const sameWeek =
    viaRules(() => weekKeyFor(booked.startsAt, timeZone, orgPolicy.workweekStartDay)) === p.weekKey;
  const others = p.booking.assignments.filter((a) => a.slotPath !== env.slotPath);
  const work = p.ledger.workMinutes - (sameWeek ? booked.minutes : 0);
  const person: PersonState = {
    ...p,
    booking: { ...p.booking, assignments: others },
    ledger: { ...p.ledger, workMinutes: work },
  };
  const open: Env = {
    ...env,
    slot: { ...env.slot, state: 'open', held: false },
    hold: undefined,
    event: { ...env.event, status: 'locked' },
  };
  const input = eligibilityInput(open, person, { now, surveyGate: false });
  return checkEligibility({ ...input, unitPolicy: { ...input.unitPolicy, ...NO_CLAIM_CAPS } });
}

/**
 * Flow 8 step 2 for one slot of a moved event: against the new time the worker's conflicts and
 * hour limits are checked again. A worker who still fits keeps the slot (hours move to the right
 * week, credit minutes follow the event); one who does not is released with a fixed reason. An
 * admin release is never a drop and never late. An assignment already checked against this event
 * version is left alone, so a retry does nothing twice; nothing is released once the event has
 * started (R-EXM-018).
 */
// @rule R-EXM-018
export async function recheckSlot(scope: TxScope, env: Env, version: number): Promise<SlotOutcome> {
  if (!isTaken(env)) return 'skipped';
  const p = await loadPerson(scope.tx, env, assigneeOf(env), nowMs(scope.now));
  const waiting = keptWaiting(p.booking, env.slotPath);
  if (waiting !== undefined) return changedWhileWaiting(scope, waiting, version);
  const booked = bookedOf(p, env.slotPath);
  if (booked.eventVersion >= version) return 'skipped';
  const now = nowMs(scope.now);
  const verdict = now >= env.event.startsAt ? null : recheck(env, p, booked, now);
  // Over the soft limit but under the hard one: ask the worker first, release if no request can be made.
  if (
    verdict?.ok &&
    verdict.needsOverCapRequest &&
    (await startMovedRequest(scope, env, p, booked, now))
  )
    return 'requested';
  const reason = verdict === null ? null : lostBecause(verdict);
  if (reason === null) return keepAndMove(scope, env, p, booked, version);
  // Notice counts from the earlier of the old and the new start, whichever the worker lost.
  const earliest = {
    ...booked,
    startsAt: Math.min(booked.startsAt, Date.parse(env.slot.startsAt)),
  };
  const noticeMinutes = noticeOf(earliest, now);
  await releaseAssignment(scope, {
    env,
    person: p,
    now,
    actorId: SYSTEM,
    reason,
    toState: 'open',
    eventType: 'slot.unassigned',
    late: null,
    noticeMinutes,
  });
  noteReleasedByChange(scope, env, p.pid, reason, now);
  return 'released';
}

/** A slot held for an open request: the event changed, so the request ends as voided (R-HRS-058). */
async function voidHeld(scope: TxScope, env: Env): Promise<SlotOutcome> {
  const cause = env.event.cancelling ? 'event_cancelled' : 'event_moved';
  const path = requestPathOf(env.unitPath, env.hold?.requestId as string);
  return (await voidRequest(scope, path, cause)) ? 'released' : 'skipped';
}

/** A kept assignment still waiting on a request: the same version is a retry, a newer one voids it. */
async function changedWhileWaiting(
  scope: TxScope,
  waiting: PendingRef,
  version: number,
): Promise<SlotOutcome> {
  if (waiting.eventVersion >= version) return 'skipped';
  return (await voidRequest(scope, waiting.requestPath, 'event_moved')) ? 'released' : 'skipped';
}

/** One slot of a `changing` event, in its own transaction; skipped when the event moved on. */
export async function processSlot(
  scope: TxScope,
  slotPath: string,
  version: number,
): Promise<SlotOutcome> {
  const env = await loadEnv(scope.tx, slotPath);
  if (env.event.status !== 'changing' || env.event.version !== version) return 'skipped';
  if (env.slot.state === 'checked_in') return keepCheckedIn(scope, env, version);
  if (env.hold?.requestId != null) return voidHeld(scope, env);
  return env.event.cancelling ? cancelSlot(scope, env) : recheckSlot(scope, env, version);
}
