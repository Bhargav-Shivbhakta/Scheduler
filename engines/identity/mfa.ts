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
// @rule R-SEC-006
export function hasMfa(org: Pick<OrgDoc, 'mfaAmrValue'>, evidence: MfaEvidence): boolean {
  if (typeof evidence.secondFactor === 'string' && evidence.secondFactor !== '') return true;
  if (evidence.mfaClaim === true) return true;
  const wanted = org.mfaAmrValue;
  return typeof wanted === 'string' && wanted !== '' && (evidence.amr ?? []).includes(wanted);
}

export function mfaEvidenceOf(token: VerifiedToken): MfaEvidence {
  return { secondFactor: token.secondFactor, mfaClaim: token.mfa === true };
}

export const stripAdmin = (roles: readonly UnitRole[]): UnitRole[] =>
  roles.filter((r) => r !== 'unit_admin');

/** Removes the unit_admin role from every unit; true when something was removed. */
export function withoutAdminRoles(units: Readonly<Record<string, readonly UnitRole[]>>): {
  units: Record<string, readonly UnitRole[]>;
  removed: boolean;
} {
  const out: Record<string, readonly UnitRole[]> = {};
  let removed = false;
  for (const [unitId, roles] of Object.entries(units)) {
    const kept = stripAdmin(roles);
    removed ||= kept.length !== roles.length;
    if (kept.length > 0) out[unitId] = kept;
  }
  return { units: out, removed };
}

/** Roles that need a second factor in a trial org: hosts and unit admins (R-SEC-068). */
export const isPrivileged = (role: UnitRole): boolean => role === 'host' || role === 'unit_admin';
export const withoutPrivileged = (roles: readonly UnitRole[]): UnitRole[] =>
  roles.filter((r) => !isPrivileged(r));

/** In a trial org, host and unit_admin are both withheld from a session with no second factor. */
// @rule R-SEC-068
export function withoutTrialPrivileged(units: Readonly<Record<string, readonly UnitRole[]>>): {
  units: Record<string, readonly UnitRole[]>;
  removed: boolean;
  /** The distinct roles taken out. */
  withheld: UnitRole[];
} {
  const out: Record<string, readonly UnitRole[]> = {};
  let removed = false;
  const withheld = new Set<UnitRole>();
  for (const [unitId, roles] of Object.entries(units)) {
    const kept = withoutPrivileged(roles);
    removed ||= kept.length !== roles.length;
    roles.filter(isPrivileged).forEach((r) => withheld.add(r));
    if (kept.length > 0) out[unitId] = kept;
  }
  return { units: out, removed, withheld: [...withheld] };
}
