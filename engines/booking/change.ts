import { completeChange } from '../calendar';
import { markProcessed } from '../audit';
import { invalidInput, recordInvalid } from './errors';
import { processSlot } from './change-slot';
import type { SlotOutcome } from './held';
import { asRecord, requireCount, requireId, requireInstant } from './validate';
import { parseEventPath, slotsOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { withRetry } from './retry';

export const CHANGE_CONSUMER = 'booking_event_change';

export interface ChangeDeps extends BookingRuntime {
  /** The `event.changed` or `event.cancelling` domain event being consumed (for its mark). */
  readonly domainEventId: string;
}

export interface ChangeOutcome {
  readonly outcome: 'completed' | 'skipped';
  readonly released: number;
  readonly moved: number;
  readonly kept: number;
  /** Assignments kept while the worker and then the coordinator decide (R-HRS-052). */
  readonly requested: number;
}

/** The event must still be `changing` at exactly this version, or the call is a stale retry. */
async function isCurrent(scope: TxScope, eventPath: string, version: number): Promise<boolean> {
  const e = asRecord(await scope.tx.get<unknown>(eventPath));
  if (e === undefined) throw invalidInput('This event does not exist.');
  if (typeof e['status'] !== 'string' || !Number.isSafeInteger(e['version']))
    throw recordInvalid('event');
  requireInstant(e['startsAt'], 'event start');
  return e['status'] === 'changing' && e['version'] === version;
}

async function slotPathsOf(
  scope: TxScope,
  eventPath: string,
  version: number,
): Promise<string[] | null> {
  if (!(await isCurrent(scope, eventPath, version))) return null;
  const found = await scope.tx.list<unknown>(slotsOf(eventPath));
  return found.map((f) => `${slotsOf(eventPath)}/${f.id}`).sort();
}

async function finish(scope: TxScope, eventPath: string, version: number, markId: string) {
  if (!(await isCurrent(scope, eventPath, version))) return false;
  const ref = parseEventPath(eventPath);
  await completeChange(eventPath, version, {
    tx: scope.tx,
    auditTx: scope.auditTx,
    now: scope.now,
    newId: scope.newId,
  });
  await markProcessed(scope.auditTx, ref.orgId, CHANGE_CONSUMER, markId, { now: scope.now });
  return true;
}

/**
 * Flow 8, steps 2 and 3: the consumer of `event.changed` and `event.cancelling`. Each held slot
 * is rechecked in its own transaction (or released on a cancel), then Calendar's
 * `completeChange` and the consumer mark are written in one last transaction. Every step is
 * keyed on the event version and the assignment, so running the consumer again does nothing
 * twice, and a consumer for an old version does nothing at all (R-EXM-018).
 */
// @rule R-EXM-018
export async function applyEventChange(
  eventPath: string,
  version: number,
  deps: ChangeDeps,
): Promise<ChangeOutcome> {
  parseEventPath(eventPath);
  requireCount(version, 'event version', 1);
  requireId(deps.domainEventId, 'domain event');
  const paths = await withRetry(deps, (scope) => slotPathsOf(scope, eventPath, version));
  const none: ChangeOutcome = { outcome: 'skipped', released: 0, moved: 0, kept: 0, requested: 0 };
  if (paths === null) return none;
  const counts: Record<SlotOutcome, number> = {
    released: 0,
    moved: 0,
    kept: 0,
    requested: 0,
    skipped: 0,
  };
  for (const path of paths) {
    counts[await withRetry(deps, (scope) => processSlot(scope, path, version))] += 1;
  }
  const done = await withRetry(deps, (scope) =>
    finish(scope, eventPath, version, deps.domainEventId),
  );
  return { ...counts, outcome: done ? 'completed' : 'skipped' };
}
