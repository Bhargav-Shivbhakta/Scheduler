import type { EventStatus, UnitPolicy } from './types';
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
export type DropDecision = {
    readonly ok: true;
    readonly late: boolean;
} | {
    readonly ok: false;
    readonly reason: DropRefusal;
    readonly late: boolean;
};
/**
 * Whether a worker may drop a slot, and whether the drop is late (strictly less than
 * lateDropHours before the start; exactly that many hours is not late). Every input is
 * validated first; invalid input throws INVALID_INPUT. A drop needs a locked event.
 */
export declare function checkDrop(input: DropInput): DropDecision;
export {};
