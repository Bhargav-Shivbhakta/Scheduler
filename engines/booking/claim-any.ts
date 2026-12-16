import { claimOnce } from './claim';
import type { SlotResult } from './claim';
import { parseAssignment, parseSlot } from './docs';
import { BookingError, invalidInput, isBookingError } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { assignmentPathOf, parseEventPath, slotsOf, unitPathOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { takeClaimAttempt } from './rate-limit';
import { withRetry } from './retry';
import { nowMs } from './validate';

interface Candidate {
  readonly path: string;
  readonly mine: boolean;
}

/** Open slots nobody else holds, found by listing the event's slots (outside the claim itself). */
async function listCandidates(scope: TxScope, eventPath: string, pid: string) {
  const now = nowMs(scope.now);
  const found: Candidate[] = [];
  for (const row of await scope.tx.list<unknown>(slotsOf(eventPath))) {
    const slot = parseSlot(row.data);
    if (slot.state !== 'open') continue;
    const path = `${slotsOf(eventPath)}/${row.id}`;
    const live = slot.holdUntil !== null && Date.parse(slot.holdUntil) > now;
    if (!live) {
      found.push({ path, mine: false });
      continue;
    }
    const a = parseAssignment(await scope.tx.get<unknown>(assignmentPathOf(path)));
    if (a.holdBy === pid) found.push({ path, mine: true });
  }
  return found;
}

/** The caller's own hold first, then the rest in a random order (Fisher-Yates). */
function ordered(list: Candidate[], random: () => number): Candidate[] {
  const rest = list.filter((c) => !c.mine);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const r = random();
    if (!(r >= 0 && r < 1)) throw invalidInput('The random number must be in [0, 1).');
    const j = Math.floor(r * (i + 1));
    [rest[i], rest[j]] = [rest[j] as Candidate, rest[i] as Candidate];
  }
  return [...list.filter((c) => c.mine), ...rest];
}

type Attempt = { won: SlotResult } | { lost: boolean };

/** One try at one slot, with no waiting and no retry; the next slot is the retry. */
async function tryOne(who: ReturnType<typeof checkCtx>, path: string, runtime: BookingRuntime) {
  try {
    return { won: await runtime.transact((scope) => claimOnce(who, path, scope)) } as Attempt;
  } catch (error) {
    if (runtime.isContention(error)) return { lost: false } as Attempt;
    const taken = isBookingError(error) && error.code === 'SLOT_TAKEN';
    if (taken || (isBookingError(error) && error.reason === 'HOLD_BY_OTHER')) return { lost: true };
    throw error;
  }
}

/**
 * "A spot in this event" (T-36): lists the open, unheld slots, tries them in a random order with
 * the single-slot claim, moves on at once when one is taken or contended (no back-off), lists
 * again once, and returns SLOT_TAKEN only after that second look found nothing left to try. A
 * slot the caller holds is tried first. Contention on every remaining slot gives BUSY_RETRY.
 */
// @rule R-CLM-036
export async function claimAny(
  ctx: unknown,
  eventPath: string,
  runtime: BookingRuntime,
): Promise<SlotResult> {
  const who = checkCtx(ctx);
  const ref = parseEventPath(eventPath);
  requireUnitRole(who, unitPathOf(ref.orgId, ref.unitId), 'worker');
  await takeClaimAttempt(who, runtime);
  const lost = new Set<string>();
  const contended = new Set<string>();
  for (let round = 0; round < 2; round += 1) {
    const found = await withRetry(runtime, (s) => listCandidates(s, eventPath, who.pid));
    for (const c of ordered(
      found.filter((x) => !lost.has(x.path)),
      runtime.random,
    )) {
      const r = await tryOne(who, c.path, runtime);
      if ('won' in r) return r.won;
      if (r.lost) {
        lost.add(c.path);
        contended.delete(c.path);
      } else contended.add(c.path);
    }
  }
  if (contended.size > 0) throw new BookingError('BUSY_RETRY', 'Very high demand. Try again.');
  throw new BookingError('SLOT_TAKEN', 'Every spot in this event is taken.');
}
