import { checkEligibility, weekKeyFor } from '../rules';
import type { Eligibility } from '../rules';
import { moveWork } from '../hours';
import { eligibilityInput } from './eligibility';
import { viaRules } from './errors';
import { loadEnv, loadPerson } from './load';
import type { BookingState, Env, PersonState } from './load';
import type { TxScope } from './ports';
import { releaseAssignment } from './release';
import { cancelSlot } from './cancel-slot';
import { keepCheckedIn } from './kept-checked-in';
import { assigneeOf, bookedOf, isTaken, noticeOf } from './held';
import type { SlotOutcome } from './held';
import { writeTrail } from './trail';
import type { BookedSlot, ReleaseReason } from './types';
import { iso, nowMs } from './validate';

const SYSTEM = 'system';

/** Claim caps limit new claims only; an admin recheck turns them off (T-37, R-EXM-039). */
const NO_CLAIM_CAPS = { weeklyClaimCap: 1_000_000, dailyShiftCap: 1_000_000 } as const;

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
    slot: { ...env.slot, state: 'open', holdUntil: null },
    assignment: { ...env.assignment, holdBy: null },
    event: { ...env.event, status: 'locked' },
  };
  const input = eligibilityInput(open, person, { now, surveyGate: false });
  return checkEligibility({ ...input, unitPolicy: { ...input.unitPolicy, ...NO_CLAIM_CAPS } });
}

function movedBooking(p: BookingState, env: Env, booked: BookedSlot, version: number) {
  const { slot } = env;
  const next: BookedSlot = {
    ...booked,
    startsAt: Date.parse(slot.startsAt),
    endsAt: Date.parse(slot.endsAt),
    minutes: slot.creditMinutes,
    eventVersion: version,
  };
  const assignments = p.booking.assignments.map((a) => (a.slotPath === env.slotPath ? next : a));
  return { next, assignments };
}

async function keepAndMove(
  scope: TxScope,
  env: Env,
  p: BookingState,
  booked: BookedSlot,
  version: number,
): Promise<SlotOutcome> {
  const now = nowMs(scope.now);
  const { next, assignments } = movedBooking(p, env, booked, version);
  const doc = {
    ...p.booking,
    assignments,
    version: p.booking.version + 1,
    updatedAt: iso(now),
    updatedBy: SYSTEM,
  };
  scope.tx.set(p.bookingPath, doc);
  const deps = { auditTx: scope.auditTx, now: scope.now, newId: scope.newId, actorId: SYSTEM };
  await moveWork(
    scope.tx,
    p.personPath,
    env.slotPath,
    booked.startsAt,
    next.startsAt,
    next.minutes,
    deps,
  );
  const same =
    next.startsAt === booked.startsAt &&
    next.endsAt === booked.endsAt &&
    next.minutes === booked.minutes;
  // Any version change is told to the assignee, a room-only change included (P-44, L10-1).
  await trailMove(deps, env, p.pid, {
    before: booked.minutes,
    after: next.minutes,
    notice: noticeOf({ ...booked, startsAt: Math.min(booked.startsAt, next.startsAt) }, now),
  });
  return same ? 'kept' : 'moved';
}

async function trailMove(
  deps: Parameters<typeof writeTrail>[0],
  env: Env,
  pid: string,
  m: { before: number; after: number; notice: number },
): Promise<void> {
  await writeTrail(deps, env.ref.orgId, {
    actorId: SYSTEM,
    action: 'slot.moved',
    target: env.slotPath,
    subjectId: pid,
    before: { minutes: m.before },
    after: {
      state: env.slot.state,
      version: env.slot.version,
      minutes: m.after,
      noticeMinutes: m.notice,
    },
    event: {
      type: 'slot.moved',
      payload: { path: env.slotPath, personId: pid, minutes: m.after, noticeMinutes: m.notice },
    },
  });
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
  const p = await loadPerson(scope.tx, env, assigneeOf(env));
  const booked = bookedOf(p, env.slotPath);
  if (booked.eventVersion >= version) return 'skipped';
  const now = nowMs(scope.now);
  const reason = now >= env.event.startsAt ? null : lostBecause(recheck(env, p, booked, now));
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
  return 'released';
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
  return env.event.cancelling ? cancelSlot(scope, env) : recheckSlot(scope, env, version);
}
