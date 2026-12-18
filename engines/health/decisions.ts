/** The pure rules of the checks that decide something. The adapters call them; nothing here does I/O. */

const DAY_MS = 24 * 3_600_000;

export interface CloseOutRow {
  /** The check-in window actually ran (a code was shown before it closed). */
  readonly checkInRan: boolean;
  readonly substitutionPending: boolean;
  readonly closeOutBlocked: boolean;
  /** The booking record and the slot's private assignment agree. */
  readonly bookingMatches: boolean;
  readonly checkInClosesAtMs: number;
  readonly endsAtMs: number;
}

export type CloseOutDecision =
  | { readonly action: 'close'; readonly lateCopy: boolean }
  | {
      readonly action: 'list';
      readonly reason: 'not_run' | 'substitution_pending' | 'blocked' | 'mismatch' | 'too_old';
    };

/**
 * H-02: closes a row only when the close-out rule is purely mechanical and the row closed no
 * more than 24 h ago. Anything else is listed and never decided here (it never chooses between
 * present and no-show). The late copy is used when the host window (`endsAt + 24 h`) has passed.
 */
// @rule R-HLT-003
// @rule R-HLT-012
export function decideCloseOut(row: CloseOutRow, nowMs: number): CloseOutDecision {
  if (!row.checkInRan) return { action: 'list', reason: 'not_run' };
  if (row.substitutionPending) return { action: 'list', reason: 'substitution_pending' };
  if (row.closeOutBlocked) return { action: 'list', reason: 'blocked' };
  if (!row.bookingMatches) return { action: 'list', reason: 'mismatch' };
  if (nowMs - row.checkInClosesAtMs > DAY_MS) return { action: 'list', reason: 'too_old' };
  return { action: 'close', lateCopy: nowMs > row.endsAtMs + DAY_MS };
}

export interface WorkEntry {
  readonly slotPath: string;
  readonly unitId: string;
  readonly minutes: number;
  readonly excluded: boolean;
}

export type RebuildDecision =
  | { readonly action: 'ok' }
  | { readonly action: 'rebuild'; readonly expected: readonly WorkEntry[] }
  | { readonly action: 'ops' };

const key = (e: WorkEntry): string => `${e.slotPath}|${e.unitId}|${e.minutes}|${e.excluded}`;

function sameEntries(a: readonly WorkEntry[], b: readonly WorkEntry[]): boolean {
  if (a.length !== b.length) return false;
  const left = a.map(key).sort();
  const right = b.map(key).sort();
  return left.every((k, i) => k === right[i]);
}

/**
 * H-04: a week's work entries are rebuilt only when the slots' private assignments and the
 * booking records give the same expected entries. When they disagree nobody can say which is
 * right, so ops looks (never guessed). Allocations and approval reductions are never part of it.
 */
// @rule R-HLT-004
export function decideRebuild(
  ledger: readonly WorkEntry[],
  fromAssignments: readonly WorkEntry[],
  fromBookings: readonly WorkEntry[],
): RebuildDecision {
  if (!sameEntries(fromAssignments, fromBookings)) return { action: 'ops' };
  if (sameEntries(ledger, fromAssignments)) return { action: 'ok' };
  return { action: 'rebuild', expected: fromAssignments };
}

export interface RequeueFact {
  /** A competitive alert or a fan-out: never re-queued, they stay with the jobs system. */
  readonly competitive: boolean;
  /** The kind is a required kind (not a preference-based one). */
  readonly required: boolean;
  /** A message already exists under the deterministic ID and has not failed for good. */
  readonly queuedOrSent: boolean;
  /** When the notice stops making sense (epoch ms); absent when the kind has no send-by time. */
  readonly sendByMs?: number;
}

export type RequeueDecision = 'requeue' | 'skip' | 'expired' | 'never';

/** H-05: re-queues a required notice under its own ID, never a competitive alert, never a stale one. */
// @rule R-HLT-005
export function decideRequeue(fact: RequeueFact, nowMs: number): RequeueDecision {
  if (fact.competitive) return 'never';
  if (!fact.required || fact.queuedOrSent) return 'skip';
  if (fact.sendByMs !== undefined && nowMs > fact.sendByMs) return 'expired';
  return 'requeue';
}

export type HoldState = 'free' | 'held' | 'unreadable';

/** H-07, H-08, H-21: only a file that is readable as free may be deleted. Unreadable counts as held. */
// @rule R-HLT-006
export function mayDelete(hold: HoldState): boolean {
  return hold === 'free';
}
