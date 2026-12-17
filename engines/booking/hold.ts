import { checkEligibility, checkHold, localDateKey } from '../rules';
import type { Ctx } from '../identity';
import { eligibilityInput } from './eligibility';
import { requireNotHost } from './host-check';
import { BookingError, viaRules } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { loadEnv, loadPerson } from './load';
import { assignmentPathOf, parseSlotPath, unitPathOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { withRetry } from './retry';
import { writeTrail } from './trail';
import type { BookingDoc, SlotDoc } from './types';
import { iso, nowMs } from './validate';

export interface HoldResult {
  readonly slotPath: string;
  /** When the hold ends, as a UTC ISO time. */
  readonly holdUntil: string;
  /** True when the worker already held this slot and nothing was written. */
  readonly existing: boolean;
}

async function holdOnce(ctx: Ctx, slotPath: string, scope: TxScope): Promise<HoldResult> {
  const ref = parseSlotPath(slotPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const env = await loadEnv(scope.tx, slotPath);
  requireNotHost(env, ctx.pid);
  const person = await loadPerson(scope.tx, env, ctx.pid, nowMs(scope.now));
  const now = nowMs(scope.now);
  // The survey gate is ignored for a hold (T-19); everything else must pass.
  const eligibility = viaRules(() =>
    checkEligibility(eligibilityInput(env, person, { now, surveyGate: false })),
  );
  const decision = viaRules(() =>
    checkHold({
      slotPath,
      eventStartsAt: env.event.startsAt,
      pendingSurveyCount: person.booking.pendingSurveyCount,
      surveysEnabled: env.surveysEnabled,
      eligibility,
      activeHold: person.booking.activeHold,
      holdsToday: person.booking.holdsToday,
      holdsDayKey: person.booking.holdsDayKey,
      timeZone: env.timeZone,
      now,
    }),
  );
  if (!decision.ok)
    throw new BookingError('HOLD_NOT_ALLOWED', 'A hold is not possible now.', decision.reason);
  const until = iso(decision.holdUntil);
  if (decision.existing) return { slotPath, holdUntil: until, existing: true };
  await writeHold(scope, { env, person, now, until, ctx });
  return { slotPath, holdUntil: until, existing: false };
}

interface HoldWrite {
  readonly env: Awaited<ReturnType<typeof loadEnv>>;
  readonly person: Awaited<ReturnType<typeof loadPerson>>;
  readonly now: number;
  readonly until: string;
  readonly ctx: Ctx;
}

function bookingWithHold(w: HoldWrite): BookingDoc {
  const b = w.person.booking;
  const today = viaRules(() => localDateKey(w.now, w.env.timeZone));
  return {
    ...b,
    activeHold: { slotPath: w.env.slotPath, until: Date.parse(w.until) },
    holdsDayKey: today,
    holdsToday: (b.holdsDayKey === today ? b.holdsToday : 0) + 1,
    version: b.version + 1,
    updatedAt: iso(w.now),
    updatedBy: w.ctx.pid,
  };
}

// @rule R-SRV-014
async function writeHold(scope: TxScope, w: HoldWrite): Promise<void> {
  const { env, person, ctx } = w;
  const slot: SlotDoc = {
    ...env.slot,
    holdUntil: w.until,
    version: env.slot.version + 1,
    updatedAt: iso(w.now),
    updatedBy: 'system',
  };
  scope.tx.set(env.slotPath, slot);
  const doc = { ...env.assignment, hostIds: env.event.hostIds, holdBy: ctx.pid };
  scope.tx.set(assignmentPathOf(env.slotPath), doc);
  scope.tx.set(person.bookingPath, bookingWithHold(w));
  await writeTrail(scope, env.ref.orgId, {
    actorId: ctx.pid,
    action: 'slot.held',
    target: env.slotPath,
    subjectId: ctx.pid,
    after: { state: slot.state, version: slot.version, holdUntil: w.until },
    event: {
      type: 'slot.held',
      payload: { path: env.slotPath, personId: ctx.pid, state: slot.state },
    },
  });
}

/**
 * Flow 6: a worker with a pending survey reserves an open slot for 2 minutes. Rules decides
 * (the survey gate is ignored but every other claim check must pass, one active hold, at most 3
 * a day, only within 72 hours of the start). With surveys switched off no hold is ever offered
 * (P-30). Holding the slot you already hold returns the same end time.
 */
// @rule R-SRV-014
export function holdSlot(
  ctx: unknown,
  slotPath: string,
  runtime: BookingRuntime,
): Promise<HoldResult> {
  const who = checkCtx(ctx);
  parseSlotPath(slotPath);
  return withRetry(runtime, (scope) => holdOnce(who, slotPath, scope));
}
