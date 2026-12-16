import type { Claims, MembershipDoc, UnitRole } from './types';
/** Bit flags in the unit map of the token; the security rules read the same values. */
export declare const ROLE_BITS: Readonly<Record<UnitRole, number>>;
export declare const MAX_UNIT_CLAIMS = 15;
export declare const MAX_CLAIMS_BYTES = 1000;
export interface ClaimMembership {
    readonly unitId: string;
    readonly data: Pick<MembershipDoc, 'roles' | 'active'>;
}
export interface ClaimIdentity {
    readonly orgId: string;
    readonly pid: string;
    readonly oa: boolean;
    readonly mfa?: boolean;
}
export declare function flagsOf(roles: readonly UnitRole[]): number;
export declare function rolesOf(flags: number): UnitRole[];
/**
 * Builds the custom-claims object for the ID token, at most 1000 bytes. Above 15 active
 * memberships, or when the unit map would not fit, the map is left out and the security rules
 * read the membership document.
 */
export declare function compactClaims(who: ClaimIdentity, memberships: readonly ClaimMembership[]): Claims;
