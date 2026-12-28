import { parseEvent } from './eligibility-input';
import type { EventStatus, UnitPolicy } from './types';
import { MS_PER_HOUR } from './types';
import { count, instant, record, text } from './validate';

export interface DropInput {
  readonly workerId: string;
  /** Who holds the slot now, or null when nobody does. */
  readonly assigneeId: string | null;
  readonly event: {
    readonly startsAt: number;
    readonly endsAt: number;
    readonly status: EventStatus;
  };
  readonly unitPolicy: Pick<UnitPolicy, 'lateDropHours'>;
  readonly now: number;
}

type DropRefusal = 'EVENT_STARTED' | 'EVENT_CHANGING' | 'EVENT_NOT_LOCKED' | 'NOT_ASSIGNEE';

export type DropDecision =
  | { readonly ok: true; readonly late: boolean }
  | { readonly ok: false; readonly reason: DropRefusal; readonly late: boolean };

/**
 * Whether a worker may drop a slot, and whether the drop is late (strictly less than
 * lateDropHours before the start; exactly that many hours is not late). Every input is
 * validated first; invalid input throws INVALID_INPUT. A drop needs a locked event.
 */
// @rule R-DRP-001, R-DRP-002, R-DRP-005, R-DRP-006, R-CLM-030
export function checkDrop(input: DropInput): DropDecision {
  const raw = record('input', input);
  const event = parseEvent(raw['event']);
  const now = instant('now', raw['now']);
  const hours = count('lateDropHours', record('unitPolicy', raw['unitPolicy'])['lateDropHours']);
  const workerId = text('workerId', raw['workerId']);
  const assigneeId = raw['assigneeId'] === null ? null : text('assigneeId', raw['assigneeId']);
  const late = event.startsAt - now < hours * MS_PER_HOUR;
  const refuse = (reason: DropRefusal): DropDecision => ({ ok: false, reason, late });
  if (assigneeId !== workerId) return refuse('NOT_ASSIGNEE');
  if (event.status === 'changing') return refuse('EVENT_CHANGING');
  if (event.status !== 'locked') return refuse('EVENT_NOT_LOCKED');
  if (now >= event.startsAt) return refuse('EVENT_STARTED');
  return { ok: true, late };
}
