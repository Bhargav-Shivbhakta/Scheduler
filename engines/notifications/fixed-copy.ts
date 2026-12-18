export type CoordinatorKind =
  | 'host_unfilled_24'
  | 'admin_unfilled_24'
  | 'host_slot_reopened'
  | 'host_event_changed'
  | 'host_event_cancelled'
  | 'review_overcap'
  | 'review_restore_skipped'
  | 'review_over_soft_limit'
  | 'review_kept_checked_in'
  | 'contest_decide_by'
  | 'contest_opened'
  | 'contest_escalated'
  | 'access_ending_admin';

/** Coordinator and host notices: fixed sentences, no worker named, no minutes (Legal N10-1). */
export const FIXED: Readonly<Record<CoordinatorKind, readonly [string, string]>> = {
  host_unfilled_24: ['A slot is still open', '1 or more slots are still open for your event.'],
  admin_unfilled_24: ['Slots are still open', 'An event in your unit still has open slots.'],
  host_slot_reopened: ['1 slot reopened', '1 slot reopened for your event.'],
  host_event_changed: ['Your event changed', 'An event you host was changed.'],
  host_event_cancelled: ['Your event was cancelled', 'An event you host was cancelled.'],
  review_overcap: ['You have an over-20 request to review', 'Open Scheduler to review it.'],
  review_restore_skipped: ['You have an allocation item to review', 'Open Scheduler to review it.'],
  review_over_soft_limit: ['You have an allocation item to review', 'Open Scheduler to review it.'],
  review_kept_checked_in: ['You have a shift item to review', 'Open Scheduler to review it.'],
  contest_opened: [
    'A correction request needs a decision',
    'A correction request was opened in your unit. Open Scheduler to review it before the due date.',
  ],
  contest_escalated: [
    'A correction request is overdue',
    'A correction request passed its decide-by time. Open Scheduler to follow up; nothing is decided automatically.',
  ],
  access_ending_admin: ['Access ends soon', 'Open Scheduler to review it.'],
  contest_decide_by: [
    'A contest needs a decision',
    'A contest is waiting for a decision. Open Scheduler to decide by the due date.',
  ],
};
