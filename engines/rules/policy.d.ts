import type { OrgPolicy, Tier, UnitPolicy } from './types';
export declare const DEFAULT_TIERS: readonly Tier[];
export declare const DEFAULT_UNIT_POLICY: UnitPolicy;
/** Default platform ceiling for the hour limits: 20 hours, in minutes (decision T-20). */
export declare const DEFAULT_CEILING_MINUTES = 1200;
export declare const DEFAULT_ORG_POLICY: OrgPolicy;
/** Validate a complete unit policy; throws RulesError INVALID_INPUT. */
export declare function validateUnitPolicy(input: unknown): UnitPolicy;
/** Apply a partial update to a policy and validate the result. */
export declare function updateUnitPolicy(current: UnitPolicy, patch: unknown): UnitPolicy;
/**
 * Validate an organization policy. Both hour limits must be at most `ceilingMinutes`, and the
 * hard limit must not exceed the soft limit. `workweekStartDay` defaults to 1 when absent.
 *
 * This engine has no roles: the CALLER must supply the ceiling. Only the platform owner may
 * raise it above the default 1200, and the caller audits every change (decision T-20).
 */
export declare function validateOrgPolicy(input: unknown, ceilingMinutes?: number): OrgPolicy;
export declare function updateOrgPolicy(current: OrgPolicy, patch: unknown, ceilingMinutes?: number): OrgPolicy;
