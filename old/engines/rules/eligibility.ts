import { parseEligibilityInput } from './eligibility-input';
import {
  accessCheck,
  conflictCheck,
  dailyCapCheck,
  enrollmentCheck,
  eventCheck,
  hardHourCheck,
  memberCheck,
  slotCheck,
  surveyCheck,
  weeklyCapCheck,
  type Check,
  type EligibilityInput,
  type EligibilityReason,
} from './eligibility-checks';

export type { AccessWindowView, EligibilityInput, EligibilityReason } from './eligibility-checks';

export type Eligibility =
  | { readonly ok: true; readonly needsOverCapRequest: boolean }
  | { readonly ok: false; readonly reason: EligibilityReason };

/** Checks in the order the claim flow lists them; the first failure is the reason. */
const CHECKS: readonly Check[] = [
  eventCheck,
  slotCheck,
  memberCheck,
  accessCheck,
  enrollmentCheck,
  conflictCheck,
  weeklyCapCheck,
  dailyCapCheck,
  hardHourCheck,
  surveyCheck,
];

/** True when allocated plus work minutes, with this slot, would pass the soft weekly limit. */
// @rule R-HRS-002, R-HRS-010, R-HRS-019
function exceedsSoftLimit(i: EligibilityInput): boolean {
  const total = i.ledger.allocatedMinutes + i.ledger.workMinutes + i.slot.creditMinutes;
  return total > i.orgPolicy.softWeeklyMinutes;
}

/**
 * Whether a worker may claim a slot. Pure: everything it needs is in the input. A claim that
 * would pass the soft weekly limit is not refused; it needs an over-cap request instead.
 */
export function checkEligibility(raw: EligibilityInput): Eligibility {
  const input = parseEligibilityInput(raw);
  for (const check of CHECKS) {
    const reason = check(input);
    if (reason !== null) return { ok: false, reason };
  }
  const needs = input.mode !== 'approval' && exceedsSoftLimit(input);
  return { ok: true, needsOverCapRequest: needs };
}
