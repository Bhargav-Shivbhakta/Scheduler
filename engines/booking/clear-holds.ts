import { parseSlot, parseSlotHold } from './docs';
import { holdPathOf, parseSlotPath } from './paths';
import type { BookingRuntime } from './ports';
import { withRetry } from './retry';
import { writeAuditOnly } from './trail';
import { iso, nowMs } from './validate';

/** Slots that have `held: true`, one page at a time (the real source pages a collection-group query). */
export interface HeldSlotSource {
  heldSlots(): AsyncIterable<string>;
}

export interface ClearOutcome {
  readonly cleared: number;
  /** Slots that could not be cleared now; the claim path still treats them as open (T-56). */
  readonly failed: readonly { readonly path: string; readonly code: string }[];
}

/**
 * Clears `held` on the public slot of an ordinary hold that has run out, and removes its hold
 * record. A request hold is left to the request sweep. Writes nothing for a slot that is not held,
 * whose hold has not ended, or that is no longer open, so a repeat changes nothing twice (T-56).
 */
// @rule R-SRV-014
export async function clearLapsedHold(slotPath: string, runtime: BookingRuntime): Promise<boolean> {
  parseSlotPath(slotPath);
  return withRetry(runtime, async (scope) => {
    const slot = parseSlot(await scope.tx.get<unknown>(slotPath));
    const hold = parseSlotHold(await scope.tx.get<unknown>(holdPathOf(slotPath)));
    const lapsed = hold !== undefined && hold.requestId === null && hold.until <= nowMs(scope.now);
    if (!slot.held || slot.state !== 'open' || !lapsed) return false;
    const cleared = {
      ...slot,
      held: false,
      version: slot.version + 1,
      updatedAt: iso(nowMs(scope.now)),
      updatedBy: 'system',
    };
    scope.tx.set(slotPath, cleared);
    scope.tx.delete(holdPathOf(slotPath));
    await writeAuditOnly(scope, parseSlotPath(slotPath).orgId, {
      actorId: 'system',
      action: 'slot.holdLapsed',
      target: slotPath,
      subjectId: hold.holderId,
      after: { state: cleared.state, version: cleared.version },
    });
    return true;
  });
}

/** Runs `clearLapsedHold` over every held slot; one that fails never stops the rest. */
// @rule R-SRV-014
export async function sweepLapsedHolds(
  source: HeldSlotSource,
  runtime: BookingRuntime,
): Promise<ClearOutcome> {
  let cleared = 0;
  const failed: { path: string; code: string }[] = [];
  for await (const path of source.heldSlots()) {
    try {
      cleared += Number(await clearLapsedHold(path, runtime));
    } catch (error) {
      failed.push({ path, code: String((error as { code?: unknown }).code ?? 'Error') });
    }
  }
  return { cleared, failed };
}
