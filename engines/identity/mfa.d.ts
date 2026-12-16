import type { VerifiedToken } from './ports';
import type { OrgDoc, UnitRole } from './types';
/** Evidence of multi-factor sign-in, from the token or from the sign-in event. */
export interface MfaEvidence {
    readonly secondFactor?: string;
    readonly amr?: readonly string[];
    /** The `mfa: true` custom claim set at sign-in from the IdP's amr evidence. */
    readonly mfaClaim?: boolean;
}
/** True for an Identity Platform second factor, the `mfa` claim, or the IdP `amr` value the organization names. */
export declare function hasMfa(org: Pick<OrgDoc, 'mfaAmrValue'>, evidence: MfaEvidence): boolean;
export declare function mfaEvidenceOf(token: VerifiedToken): MfaEvidence;
export declare const stripAdmin: (roles: readonly UnitRole[]) => UnitRole[];
/** Removes the unit_admin role from every unit; true when something was removed. */
export declare function withoutAdminRoles(units: Readonly<Record<string, readonly UnitRole[]>>): {
    units: Record<string, readonly UnitRole[]>;
    removed: boolean;
};
