import type { Claims, MembershipDoc, UnitRole } from './types';

/** Bit flags in the unit map of the token; the security rules read the same values. */
export const ROLE_BITS: Readonly<Record<UnitRole, number>> = {
  unit_admin: 1,
  host: 2,
  worker: 4,
};

export const MAX_UNIT_CLAIMS = 15;
export const MAX_CLAIMS_BYTES = 1000;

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

export function flagsOf(roles: readonly UnitRole[]): number {
  return roles.reduce((sum, role) => sum | ROLE_BITS[role], 0);
}

export function rolesOf(flags: number): UnitRole[] {
  return (Object.keys(ROLE_BITS) as UnitRole[]).filter((r) => (flags & ROLE_BITS[r]) !== 0);
}

const sizeOf = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * Builds the custom-claims object for the ID token, at most 1000 bytes. Above 15 active
 * memberships, or when the unit map would not fit, the map is left out and the security rules
 * read the membership document.
 */
// @rule R-SEC-008
export function compactClaims(who: ClaimIdentity, memberships: readonly ClaimMembership[]): Claims {
  const active = memberships.filter((m) => m.data.active && m.data.roles.length > 0);
  const base: Claims = {
    orgId: who.orgId,
    pid: who.pid,
    oa: who.oa,
    ...(who.mfa === true ? { mfa: true as const } : {}),
  };
  if (active.length > MAX_UNIT_CLAIMS) return base;
  const full: Claims = {
    ...base,
    u: Object.fromEntries(active.map((m) => [m.unitId, flagsOf(m.data.roles)])),
  };
  return sizeOf(full) > MAX_CLAIMS_BYTES ? base : full;
}
