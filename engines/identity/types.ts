/**
 * A worker's access window (P-49). Instants are ISO-8601 UTC strings; `endsAt` is exclusive
 * and is 00:00 org time on the day after the last day of access.
 */
export interface WorkerAccess {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly kind: 'term' | 'temporary';
  readonly termIds: readonly string[];
  readonly setBy: 'import' | 'coordinator';
  /** The `endsAt` the 7-day notice was last queued for; null before any notice. */
  readonly noticeSentFor: string | null;
}

/** Roles a person can hold inside one unit. */
export type UnitRole = 'unit_admin' | 'host' | 'worker';
/** Every role the engine knows; `org_admin` is organization-wide. */
export type Role = UnitRole | 'org_admin';

export type OrgStatus = 'pending' | 'active' | 'suspended';

/** `orgs/{o}` (server only). */
export interface OrgDoc {
  readonly slug: string;
  readonly ssoTenantId: string;
  /** The one sign-in provider (SAML or OIDC) allowed to sign people in; e.g. `saml.alpha-idp`. */
  readonly ssoProviderId: string;
  /** Where the stable subject comes from: `persistent_name_id` (the provider's user ID) or a named attribute. */
  readonly ssoSubjectAttribute: string;
  readonly status: OrgStatus;
  /** Set by the platform owner with `hecvatRef`; both are needed before anyone can sign in (R-PRV-017). */
  readonly agreementSignedAt?: Date | null;
  readonly hecvatRef?: string | null;
  /** Value of the IdP `amr` claim that proves multi-factor sign-in, when the IdP is the second factor. */
  readonly mfaAmrValue?: string | null;
  readonly sessionIdleHours?: number;
  readonly sessionMaxDays?: number;
  /** Trial fields (T2-017). A `trial` org is shadow-only and is deleted when the trial ends. */
  readonly kind?: 'standard' | 'trial';
  readonly signInMode?: 'saml' | 'trial_sdsu';
  readonly allowedEmailDomain?: string;
  readonly microsoftTenantId?: string | null;
  /** The P- decision row that records SDSU IT's written approval of Microsoft sign-in (TR-8). */
  readonly microsoftItApprovalRef?: string | null;
  readonly trialStartsAt?: Date | null;
  readonly trialEndsAt?: Date | null;
  readonly surveysEnabled?: boolean;
  readonly scoreEnabled?: boolean;
  readonly overCapRequestsEnabled?: boolean;
  readonly operatorName?: string;
  readonly privacyContact?: string;
  /** Dates the owner enters for gate items 3 and 4 (ISO dates). */
  readonly trialGate?: { readonly chairNotifiedAt?: string; readonly shadowConfirmedAt?: string };
  /** Email domains people may be added with (for example `sdsu.edu`); set with the agreement. */
  readonly allowedEmailDomains?: readonly string[];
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
  /** Tokens issued before this instant are rejected (stored as a Firestore Timestamp). */
  readonly tokensValidAfter: Date;
  /** Last activity of the session; written at most every 15 minutes. */
  readonly lastActiveAt: Date | null;
  /** Trial notice acknowledgement `{version, at}` (T2-017); absent until the person agrees. */
  /** The date the tester's written consent was received (a date only; the file is never stored). */
  readonly trialConsentRecordedAt?: string;
  readonly trialNoticeAck?: { readonly version: string; readonly at: string } | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
}

/** `orgs/{o}/units/{u}/memberships/{p}`. */
export interface MembershipDoc {
  /** Organization and person IDs, so a person's memberships are found without unit documents. */
  readonly orgId: string;
  readonly personId: string;
  readonly roles: readonly UnitRole[];
  readonly active: boolean;
  /** Weekly grading minutes the unit plans for this worker (Hours reads it; set by Import). */
  readonly defaultGradingMinutesPerWeek?: number;
  /** Required while `roles` contains `worker` (R-ACC-030); host and admin roles have no window. */
  readonly workerAccess?: WorkerAccess;
  /** Counts every access change; the callables take the expected value (VERSION_CONFLICT). */
  readonly version?: number;
  /** Set when the worker role was closed because access ended (not by a roster removal). */
  readonly endReason?: 'access_ended';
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
  /** Active roles per unit ID. Admin roles are left out when the session shows no multi-factor sign-in. */
  readonly units: Readonly<Record<string, readonly UnitRole[]>>;
  /** True when admin roles were withheld because the token shows no multi-factor sign-in. */
  readonly mfaRequired?: boolean;
  /** In a trial org: the roles withheld for want of a phone second factor (R-SEC-068). */
  readonly withheldRoles?: readonly UnitRole[];
  /**
   * True when the person's only access is the 30-day records-only view after worker access
   * ended (R-ACC-038): no unit roles, own records only.
   */
  readonly recordsOnly?: boolean;
}

/** The platform owner: acts on organizations, belongs to none. */
export interface PlatformCtx {
  readonly uid: string;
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
  readonly type: 'person.added' | 'person.removed' | 'membership.changed' | 'orgAdmin.changed';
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
  /** True only when the sign-in showed multi-factor evidence; the rules need it for admin access. */
  readonly mfa?: true;
  /** Unit ID to role bit flags; omitted above 15 memberships. */
  readonly u?: Readonly<Record<string, number>>;
}
