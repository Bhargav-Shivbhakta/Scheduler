import type { EventStatus, UnitPolicy } from './types';
import { MS_PER_HOUR } from './types';

export interface DropInput {
  readonly workerId: string;
  /** Who holds the slot now, or null when nobody does. */
  readonly assigneeId: string | null;
  readonly event: { readonly startsAt: number; readonly status: EventStatus };
  readonly unitPolicy: Pick<UnitPolicy, 'lateDropHours'>;
  readonly now: number;
}

export type DropDecision =
  | { readonly ok: true; readonly late: boolean }
  | {
      readonly ok: false;
      readonly reason: 'EVENT_STARTED' | 'EVENT_CHANGING' | 'NOT_ASSIGNEE';
      readonly late: boolean;
    };

/**
 * Whether a worker may drop a slot, and whether the drop is late (strictly less than
 * lateDropHours before the start; exactly that many hours is not late).
 */
// @rule R-DRP-001, R-DRP-002, R-DRP-005, R-DRP-006
export function checkDrop(input: DropInput): DropDecision {
  const { event, now, workerId, assigneeId, unitPolicy } = input;
  const late = event.startsAt - now < unitPolicy.lateDropHours * MS_PER_HOUR;
  if (assigneeId !== workerId) return { ok: false, reason: 'NOT_ASSIGNEE', late };
  if (event.status === 'changing') return { ok: false, reason: 'EVENT_CHANGING', late };
  if (now >= event.startsAt) return { ok: false, reason: 'EVENT_STARTED', late };
  return { ok: true, late };
}
