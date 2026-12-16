import type { EligibilityInput } from './eligibility-checks';
import type { EventView } from './types';
export declare function parseEvent(raw: unknown): EventView;
/**
 * Validates every field a claim check reads and returns a normalized copy. Anything missing,
 * NaN, negative, fractional or of the wrong type throws RulesError INVALID_INPUT (fail closed).
 * Ledger fields have no default: a missing one throws. `surveysEnabled` undefined means off.
 */
export declare function parseEligibilityInput(i: EligibilityInput): EligibilityInput;
