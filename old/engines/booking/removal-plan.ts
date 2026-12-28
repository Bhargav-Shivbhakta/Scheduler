import { parseBooking } from './docs';
import { recordInvalid } from './errors';
import { bookingCollectionOf } from './paths';
import type { BookingRuntime, TxScope } from './ports';
import { withRetry } from './retry';
import { isId, nowMs } from './validate';

/** One slot a roster removal plans to free, with the term and start taken when the plan was made. */
export interface PlannedSlot {
  readonly slotPath: string;
  readonly startsAt: number;
  readonly termId: string;
  /** Set in the same transaction that frees the slot, so a retry never counts it twice. */
  readonly released: boolean;
}

interface PlanDoc {
  readonly slots: readonly PlannedSlot[];
  readonly createdAt: string;
}

export const removalPlanPathOf = (orgId: string, eventKey: string): string =>
  `orgs/${orgId}/removalPlans/${eventKey}`;

function parsePlan(raw: unknown): readonly PlannedSlot[] {
  const slots = (raw as { slots?: unknown } | undefined)?.slots;
  const ok = (s: Partial<PlannedSlot>) =>
    typeof s.slotPath === 'string' &&
    Number.isSafeInteger(s.startsAt) &&
    typeof s.termId === 'string' &&
    typeof s.released === 'boolean';
  if (!Array.isArray(slots) || !slots.every(ok)) throw recordInvalid('removal plan');
  return slots as PlannedSlot[];
}

/** The person's future assignments in this unit, from committed data, oldest first. */
async function futureSlots(
  scope: TxScope,
  orgId: string,
  pid: string,
  unitId: string,
  fromMs: number,
) {
  const now = nowMs(scope.now);
  const records = await scope.tx.list<unknown>(bookingCollectionOf(orgId, pid));
  const found = new Map<string, PlannedSlot>();
  for (const r of records)
    for (const a of parseBooking(r.data).assignments)
      if (a.unitId === unitId && a.startsAt > now && a.startsAt >= fromMs && !found.has(a.slotPath))
        found.set(a.slotPath, {
          slotPath: a.slotPath,
          startsAt: a.startsAt,
          termId: r.id,
          released: false,
        });
  return [...found.values()].sort((a, b) => a.startsAt - b.startsAt);
}

/**
 * The slots a removal frees. With a key (the removal's domain event ID) the list is saved in the
 * first transaction and every retry reads it back, so `person.shiftsReleased` reports the whole
 * planned list even when a run failed part-way (R-NOT-039). Without a key nothing is saved.
 */
// @rule R-NOT-039
export async function planRemoval(
  runtime: BookingRuntime,
  orgId: string,
  pid: string,
  unitId: string,
  eventKey: string | undefined,
  fromMs = 0,
): Promise<readonly PlannedSlot[]> {
  if (eventKey !== undefined && !isId(eventKey)) throw recordInvalid('removal key');
  return withRetry(runtime, async (scope) => {
    const path = eventKey === undefined ? null : removalPlanPathOf(orgId, eventKey);
    if (path !== null) {
      const saved = await scope.tx.get<unknown>(path);
      if (saved !== undefined) return parsePlan(saved);
    }
    const slots = await futureSlots(scope, orgId, pid, unitId, fromMs);
    if (path !== null) scope.tx.set(path, { slots, createdAt: scope.now().toISOString() });
    return slots;
  });
}

/** Marks one planned slot as freed; called in the same transaction that frees it. */
export async function markFreed(scope: TxScope, orgId: string, key: string, slotPath: string) {
  const path = removalPlanPathOf(orgId, key);
  const saved = await scope.tx.get<PlanDoc>(path);
  const slots = parsePlan(saved);
  const mark = (s: PlannedSlot) => (s.slotPath === slotPath ? { ...s, released: true } : s);
  scope.tx.set(path, { ...saved, slots: slots.map(mark) });
}

/** The planned slots as they stand now (read after the last release). */
export async function freedSlots(runtime: BookingRuntime, orgId: string, key: string) {
  const saved = await withRetry(runtime, (scope) =>
    scope.tx.get<unknown>(removalPlanPathOf(orgId, key)),
  );
  return parsePlan(saved).filter((s) => s.released);
}
