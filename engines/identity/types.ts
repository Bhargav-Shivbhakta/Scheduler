/** Roles a person can hold inside one unit. */
export type UnitRole = 'unit_admin' | 'host' | 'worker';
/** Every role the engine knows; `org_admin` is organization-wide. */
export type Role = UnitRole | 'org_admin';

export type OrgStatus = 'pending' | 'active' | 'suspended';

/** `orgs/{o}` (server only). */
export interface OrgDoc {
  readonly slug: string;
  readonly ssoTenantId: string;
  readonly status: OrgStatus;
}

/** `orgs/{o}/people/{p}`; `p` is the `pid` claim. Times are ISO-8601 UTC strings. */
export interface PersonDoc {
  readonly emailLower: string;
  readonly displayName: string;
  /** Stable SSO attribute (persistent NameID or eduPersonPrincipalName); bound at first sign-in. */
  readonly samlSubject: string | null;
  /** Auth-provider user ID, bound at first sign-in; used to revoke refresh tokens. */
  readonly authUid: string | null;
  readonly status: 'active' | 'removed';
  readonly orgAdmin: boolean;
  /** Tokens issued before this instant are rejected. */
  readonly tokensValidAfter: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** `orgs/{o}/units/{u}/memberships/{p}`. */
export interface MembershipDoc {
  readonly roles: readonly UnitRole[];
  readonly active: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** `orgs/{o}/units/{u}`. */
export interface UnitDoc {
  readonly name: string;
  readonly status: 'active' | 'archived';
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** Who is calling, built on the server from a verified token and the membership documents. */
export interface Ctx {
  readonly orgId: string;
  readonly pid: string;
  /** Organization admin flag. */
  readonly oa: boolean;
  /** Active roles per unit ID. */
  readonly units: Readonly<Record<string, readonly UnitRole[]>>;
}

/**
 * Audit entry shape shared by every engine (`orgs/{o}/audit/{id}`).
 * The Audit engine (T2-005) owns writing it; engines return entries for the caller's transaction.
 */
export interface AuditEntry {
  readonly actorId: string;
  readonly action: string;
  readonly target: string;
  readonly before: unknown;
  readonly after: unknown;
  readonly at: string;
}

/** Domain event shape shared by every engine (`orgs/{o}/domainEvents/{id}`). */
export interface DomainEvent {
  readonly id: string;
  readonly type: 'person.added' | 'person.removed' | 'membership.changed';
  readonly payload: Readonly<Record<string, unknown>>;
  readonly at: string;
}

/** A change result: the value plus what the caller must record in the same transaction. */
export interface Written<T> {
  readonly value: T;
  readonly audit: readonly AuditEntry[];
  readonly events: readonly DomainEvent[];
}

/** Compact custom claims placed on the ID token. */
export interface Claims {
  readonly orgId: string;
  readonly pid: string;
  readonly oa: boolean;
  /** Unit ID to role bit flags; omitted above 15 memberships. */
  readonly u?: Readonly<Record<string, number>>;
}
