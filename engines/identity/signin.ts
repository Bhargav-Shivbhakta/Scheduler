import { effectiveRoles, isRecordsOnly } from './access-window';
import { compactClaims, type ClaimMembership } from './claims';
import { notAuthorized } from './errors';
import { hasMfa, stripAdmin, type MfaEvidence } from './mfa';
import { emailIndexPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import { subjectOf } from './subject';
import type { AuditEntry, Claims, OrgDoc, PersonDoc } from './types';

/** One entry of the user's provider data: the provider's ID and the user's ID at that provider. */
export interface ProviderEntry {
  readonly providerId: string;
  readonly uid: string;
}

/** What the sign-in blocking function receives, already normalised by the composition root. */
export interface SignInEvent extends Pick<MfaEvidence, 'amr'> {
  readonly tenantId: string;
  readonly authUid: string;
  /** The provider the user signed in with (for example `saml.alpha-idp`, or `password`). */
  readonly signInProviderId: string;
  readonly providers: readonly ProviderEntry[];
  /** SAML attributes or OIDC claims released by the provider. */
  readonly attributes: Readonly<Record<string, unknown>>;
  /** The email the IdP asserted. */
  readonly email: string;
}

export interface SignInDecision {
  readonly orgId: string;
  readonly pid: string;
  readonly claims: Claims;
  readonly audit: readonly AuditEntry[];
}

const DENIED = 'This account cannot sign in here.';

/** The organization must be active with its agreement and HECVAT reference on record (R-PRV-017). */
// @rule R-PRV-017
function requireSignableOrg(org: OrgDoc | undefined): OrgDoc {
  const agreed = org?.agreementSignedAt instanceof Date;
  const ref = typeof org?.hecvatRef === 'string' && org.hecvatRef !== '';
  if (org?.status !== 'active' || !agreed || !ref) throw notAuthorized(DENIED);
  return org;
}

/** First sign-in binds the roster record by the IdP-asserted email; afterwards only the subject matches. */
async function findPerson(deps: IdentityDeps, orgId: string, subject: string, email: string) {
  const bySubject = await deps.tx.findOne<PersonDoc>(
    `orgs/${orgId}/people`,
    'samlSubject',
    subject,
  );
  if (bySubject) return { pid: bySubject.id, person: bySubject.data, first: false };
  const index = await deps.tx.get<{ pid: string }>(emailIndexPath(orgId, email));
  const person = index ? await deps.tx.get<PersonDoc>(personPath(orgId, index.pid)) : undefined;
  if (!index || !person || person.samlSubject !== null) return undefined;
  return { pid: index.pid, person, first: true };
}

function claimsFor(
  org: OrgDoc,
  ids: { orgId: string; pid: string; orgAdmin: boolean },
  ms: readonly ClaimMembership[],
  evidence: MfaEvidence,
): Claims {
  // Only the IdP's per-assertion amr value counts here. An Identity Platform second factor is
  // checked on every request (rules and resolveSession) and is never cached as a claim.
  const mfa = hasMfa(org, { amr: evidence.amr });
  const kept = mfa
    ? ms
    : ms.map((m) => ({ ...m, data: { ...m.data, roles: stripAdmin(m.data.roles) } }));
  return compactClaims({ orgId: ids.orgId, pid: ids.pid, oa: mfa && ids.orgAdmin, mfa }, kept);
}

/**
 * Blocking sign-in. The sign-in provider must be exactly the organization's configured SAML or
 * OIDC provider; the subject comes from that provider's entry or the configured attribute; the
 * person needs an active roster record. Any failure is NOT_AUTHORIZED with the same message.
 * The first binding of subject to person is audited (R-SEC-004).
 */
// @rule R-SEC-002
// @rule R-SEC-003
// @rule R-SEC-004
// @rule R-SEC-005
// @rule R-ACC-001
// @rule R-ACC-038
export async function beforeSignIn(
  event: SignInEvent,
  deps: IdentityDeps,
): Promise<SignInDecision> {
  const found = await deps.tx.findOne<OrgDoc>('orgs', 'ssoTenantId', String(event?.tenantId ?? ''));
  const org = requireSignableOrg(found?.data);
  const orgId = found?.id ?? '';
  const subject = subjectOf(org, event);
  const email = typeof event.email === 'string' ? event.email.trim().toLowerCase() : '';
  if (subject === undefined || email === '' || !event.authUid) throw notAuthorized(DENIED);
  const hit = await findPerson(deps, orgId, subject, email);
  if (hit === undefined) throw notAuthorized(DENIED);
  const memberships = await deps.tx.listMemberships(orgId, hit.pid);
  const now = deps.now();
  const open = memberships.filter((m) => effectiveRoles(m.data, now.getTime()).length > 0);
  // After worker access ends, the person may open their own records for 30 days (R-ACC-038).
  const recordsOnly =
    !hit.person.orgAdmin && open.length === 0 && isRecordsOnly(memberships, now.getTime());
  const statusOk =
    hit.person.status === 'active' || (recordsOnly && hit.person.status === 'removed');
  if (!statusOk) throw notAuthorized(DENIED);
  if (!hit.person.orgAdmin && open.length === 0 && !recordsOnly) throw notAuthorized(DENIED);
  const bound = { ...hit.person, samlSubject: subject, authUid: event.authUid, lastActiveAt: now };
  deps.tx.set(personPath(orgId, hit.pid), { ...bound, updatedAt: now.toISOString() });
  const ids = { orgId, pid: hit.pid, orgAdmin: hit.person.orgAdmin };
  const effective = open.map((m) => ({
    ...m,
    data: { ...m.data, roles: effectiveRoles(m.data, now.getTime()) },
  }));
  const claims = claimsFor(org, ids, effective, event);
  const audit = [
    ...(hit.first ? [bindingAudit(hit.pid, orgId, subject, now)] : []),
    ...(recordsOnly ? [recordsOnlyAudit(hit.pid, orgId, now)] : []),
  ];
  return { orgId, pid: hit.pid, claims, audit };
}

/** Legal LB-3: every records-only sign-in is written down; it names no email. */
function recordsOnlyAudit(pid: string, orgId: string, at: Date): AuditEntry {
  return {
    actorId: pid,
    action: 'identity.recordsOnlySignIn',
    target: personPath(orgId, pid),
    before: null,
    after: { kind: 'records_only' },
    at: at.toISOString(),
  };
}

function bindingAudit(pid: string, orgId: string, subject: string, at: Date): AuditEntry {
  const target = personPath(orgId, pid);
  return {
    actorId: pid,
    action: 'signin.bindSubject',
    target,
    before: null,
    after: { subject },
    at: at.toISOString(),
  };
}
