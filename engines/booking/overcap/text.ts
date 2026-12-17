/** Fixed texts (Legal T2-008 rows 5, 6, 7). Screens fill the `{}` fields; nothing here is free text. */
export const WORKER_TEXT_VERSION = 'worker-v1';
export const WORKER_CONFIRMATION_TEXT =
  'Confirm that you will grade no more than {n} hours for {unit} in the week of {date}, so your total stays within {limit} hours. If you end up working more, tell your coordinator so all hours are paid.';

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
