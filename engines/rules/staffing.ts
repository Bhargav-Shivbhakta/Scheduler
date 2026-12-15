import { invalidInput } from './errors';
import type { Tier, UnitPolicy } from './types';

function tierSlots(headcount: number, tiers: readonly Tier[]): number {
  for (const t of tiers) {
    if (t.maxHeadcount === null || headcount <= t.maxHeadcount) return t.slots;
  }
  throw invalidInput('The policy has no tier for this head count.');
}

function requireCount(name: string, v: number, min: number): void {
  if (!Number.isSafeInteger(v) || v < min) {
    throw invalidInput(`${name} must be a whole number of at least ${min}.`);
  }
}

/**
 * Slots an event needs: the larger of the head-count tier and one per room, plus the extra
 * the host asked for. The host is never counted; extra can add slots, never remove them.
 */
// @rule R-STF-001, R-STF-002, R-STF-003, R-STF-004, R-STF-005, R-STF-007, R-STF-008, R-STF-009, R-STF-014
export function requiredSlots(
  headcount: number,
  roomCount: number,
  extraRequested: number,
  policy: Pick<UnitPolicy, 'tiers'>,
): number {
  requireCount('headcount', headcount, 1);
  requireCount('roomCount', roomCount, 1);
  requireCount('extraRequested', extraRequested, 0);
  return Math.max(tierSlots(headcount, policy.tiers), roomCount) + extraRequested;
}
