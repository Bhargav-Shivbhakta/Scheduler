import { type EligibilityInput, type EligibilityReason } from './eligibility-checks';
export type { EligibilityInput, EligibilityReason } from './eligibility-checks';
export type Eligibility = {
    readonly ok: true;
    readonly needsOverCapRequest: boolean;
} | {
    readonly ok: false;
    readonly reason: EligibilityReason;
};
/**
 * Whether a worker may claim a slot. Pure: everything it needs is in the input. A claim that
 * would pass the soft weekly limit is not refused; it needs an over-cap request instead.
 */
export declare function checkEligibility(raw: EligibilityInput): Eligibility;
