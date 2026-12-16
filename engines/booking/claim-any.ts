import { claimOnce } from './claim';
import type { SlotResult } from './claim';
import { parseAssignment, parseSlot } from './docs';
import { BookingError, invalidInput, isBookingError } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { assignmentPathOf, parseEventPath, slotsOf, unitPathOf } from './paths';
import type { BookingRuntime, SnapshotReader } from './ports';
import { takeClaimAttempt } from './rate-limit';
import { nowMs } from './validate';

interface Candidate {
  readonly path: string;
  readonly mine: boolean;
}

/**
 * The slots worth trying, from one plain-read snapshot: open slots nobody else holds, the caller's
 * own live hold, and any slot the caller already has in this event (claiming it again returns the
 * existing assignment). Taken and foreign-held slots are left out.
 */
async function listCandidates(r: SnapshotReader, eventPath: string, pid: string, now: number) {
  const found: Candidate[] = [];
  for (const row of await r.listAll<unknown>(slotsOf(eventPath))) {
    const slot = parseSlot(row.data);
    const path = `${slotsOf(eventPath)}/${row.id}`;
    const live = slot.holdUntil !== null && Date.parse(slot.holdUntil) > now;
    const open = slot.state === 'open';
    if (open && !live) {
      found.push({ path, mine: false });
      continue;
    }
    if (!open && slot.state !== 'assigned' && slot.state !== 'checked_in') continue;
    const a = parseAssignment(await r.get<unknown>(assignmentPathOf(path)));
    if (a.holdBy === pid || a.assigneeId === pid) found.push({ path, mine: true });
  }
  return found;
}

/** The caller's own hold first, then the rest in a random order (Fisher-Yates). */
function ordered(list: Candidate[], random: () => number): Candidate[] {
  const rest = list.filter((c) => !c.mine);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(unit(random) * (i + 1));
    [rest[i], rest[j]] = [rest[j] as Candidate, rest[i] as Candidate];
  }
  return [...list.filter((c) => c.mine), ...rest];
}

/**
 * Claimants who all arrive at the instant a slot opens are spread over this many milliseconds
 * before their first try (the emulator showed that claimants arriving together all hold a read lock on the same slot, none can commit, and every one aborts). This happens once;
 * moving from one slot to the next never waits (T-36).
 */
export const START_SPREAD_MS = 1000;

function unit(random: () => number): number {
  const r = random();
  if (!(r >= 0 && r < 1)) throw invalidInput('The random number must be in [0, 1).');
  return r;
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
  await runtime.sleep(Math.floor(unit(runtime.random) * START_SPREAD_MS));
  const lost = new Set<string>();
  let contended = new Set<string>();
  const list = () => runtime.snapshot((r) => listCandidates(r, eventPath, who.pid, nowMs(r.now)));
  for (let round = 0; round < 2; round += 1) {
    const found = await list();
    contended = stillOpen(contended, found);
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
  // A last look: a contended slot that is gone by now no longer counts as busy (R-CLM-038).
  if (contended.size > 0 && stillOpen(contended, await list()).size > 0)
    throw new BookingError('BUSY_RETRY', 'Very high demand. Try again.');
  throw new BookingError('SLOT_TAKEN', 'Every spot in this event is taken.');
}

/** Only the contended slots that are still on the list of open candidates. */
function stillOpen(contended: Set<string>, found: Candidate[]): Set<string> {
  const open = new Set(found.map((c) => c.path));
  return new Set([...contended].filter((p) => open.has(p)));
}
