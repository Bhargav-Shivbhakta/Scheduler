import { expect, it } from 'vitest';
import {
  APPROVED_WORKER_TEXT,
  SWITCH_OFF_COORDINATOR_TEXT,
  SWITCH_OFF_WORKER_TEXT,
  WORKER_CONFIRMATION_TEXT,
  WORKER_TEXT_VERSION,
} from './text';

// Legal's exact words (T2-008 pre-review row 5), first person, "recorded and paid" (R-HRS-056)
it('[R-HRS-056] the worker confirms in first person: "so all my hours are recorded and paid"', () => {
  expect(WORKER_TEXT_VERSION).toBe('worker-v2');
  expect(WORKER_CONFIRMATION_TEXT).toBe(
    'I will grade no more than {n} hours for {unit} in the week of {date}, so my total stays within {limit} hours. If I end up working more, I will tell my coordinator so all my hours are recorded and paid.',
  );
});

it('[R-HRS-056] once approved the worker is told the new maximum and to report any extra hours', () => {
  expect(APPROVED_WORKER_TEXT).toBe(
    'Approved. Your grading this week is now {n} hours. Do not grade more than {n} hours. If you do, tell your coordinator so your hours are recorded and paid.',
  );
});

it("[R-HRS-064] the texts for a request ended by the switch are Legal's exact words", () => {
  expect(SWITCH_OFF_WORKER_TEXT).toBe(
    'Your request for approval has ended because over-20 requests were turned off for your university. This was not a decline and does not count as a drop. To take this shift, ask your coordinator to lower your grading hours first.',
  );
  expect(SWITCH_OFF_COORDINATOR_TEXT).toBe(
    'Open requests for approval in your department ended because over-20 requests were turned off for your university.',
  );
});
