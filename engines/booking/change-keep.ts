import { moveWork } from '../hours';
import type { BookingState, Env } from './load';
import type { TxScope } from './ports';
import { noticeOf } from './held';
import type { SlotOutcome } from './held';
import { writeTrail } from './trail';
import type { BookedSlot } from './types';
import { iso, nowMs } from './validate';

const SYSTEM = 'system';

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

export async function keepAndMove(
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
