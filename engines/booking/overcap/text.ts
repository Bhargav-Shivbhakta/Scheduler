/** Fixed texts (Legal T2-008 rows 5, 6, 7). Screens fill the `{}` fields; nothing here is free text. */
export const WORKER_TEXT_VERSION = 'worker-v2';
export const WORKER_CONFIRMATION_TEXT =
  'I will grade no more than {n} hours for {unit} in the week of {date}, so my total stays within {limit} hours. If I end up working more, I will tell my coordinator so all my hours are recorded and paid.';

/** What the worker is told once the coordinator approves (Legal T2-008 row 5 (v)). */
export const APPROVED_WORKER_TEXT =
  'Approved. Your grading this week is now {n} hours. Do not grade more than {n} hours. If you do, tell your coordinator so your hours are recorded and paid.';

export const COORDINATOR_TEXT_VERSION = 'coordinator-v1';
export const COORDINATOR_CONFIRMATION_TEXT =
  "I confirm this worker's grading for the week of {date} is reduced to {n} hours, so their total work this week, including any other campus job, will not exceed {limit} hours.";

export const OTHER_JOB_NOTE = 'Has another campus job. Check total hours.';

export const TOO_LATE_TEXT =
  "It's too close to the event to request approval. Ask your coordinator to lower your grading hours for this week first.";

/** Neutral words that name no other department, allocation or minutes (Legal T2-008 row 7). */
export const TOO_LOW_COORDINATOR_TEXT =
  "This request can't be approved in this department. Lowering this department's grading hours for the week is not enough to keep the total within {limit} hours, and approvals across departments aren't available yet. You can decline it. Otherwise it expires on {date, time}.";
export const TOO_LOW_WORKER_TEXT =
  "Your coordinator can't approve this request in this department, because of how your hours are split between appointments. It stays open until {date, time}. You don't need to do anything.";
export const NOT_APPROVABLE_TEXT =
  "Your coordinator can't approve this request in this department, because of how your hours are split between appointments. You don't need to do anything.";

/**
 * Why a request ended when the feature was switched off (Legal T2-008 round 3, M3). Notifications
 * sends the worker's text for `overcap.voided` with `reason: 'switch_off'` and one coordinator
 * notice per unit; neither names a person or an hours figure.
 */
export const SWITCH_OFF_WORKER_TEXT =
  'Your request for approval has ended because over-20 requests were turned off for your university. This was not a decline and does not count as a drop. To take this shift, ask your coordinator to lower your grading hours first.';
export const SWITCH_OFF_COORDINATOR_TEXT =
  'Open requests for approval in your department ended because over-20 requests were turned off for your university.';
