import { compactClaims } from './claims';
import { invalidInput, notAuthorized } from './errors';
import { personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Claims, OrgDoc, PersonDoc } from './types';

/** The stable SSO attribute: a persistent NameID or eduPersonPrincipalName, never an email. */
export interface SsoSubject {
  readonly kind: 'persistent_name_id' | 'eppn';
  readonly value: string;
}

/** What the sign-in blocking function receives, already normalised by the composition root. */
export interface SignInEvent {
  readonly tenantId: string;
  readonly authUid: string;
  readonly subject: SsoSubject;
  readonly email: string;
}

export interface SignInDecision {
  readonly orgId: string;
  readonly pid: string;
  readonly claims: Claims;
}

function readEvent(event: SignInEvent): { subject: string; email: string } {
  const kind = event.subject?.kind;
  const value = event.subject?.value;
  const okKind = kind === 'persistent_name_id' || kind === 'eppn';
  if (!okKind || typeof value !== 'string' || value.trim() === '' || value.length > 256)
    throw invalidInput('The sign-in has no stable identifier.');
  const hasIds = typeof event.tenantId === 'string' && event.tenantId !== '';
  if (!hasIds || typeof event.authUid !== 'string' || event.authUid === '')
    throw invalidInput('The sign-in is incomplete.');
  const email = typeof event.email === 'string' ? event.email.trim().toLowerCase() : '';
  return { subject: `${kind}:${value.trim()}`, email };
}

/** First sign-in binds the roster record by email; after that only the SSO subject matches. */
async function findPerson(
  deps: IdentityDeps,
  orgId: string,
  subject: string,
  email: string,
): Promise<{ pid: string; person: PersonDoc } | undefined> {
  const people = `orgs/${orgId}/people`;
  const bySubject = await deps.tx.findOne<PersonDoc>(people, 'samlSubject', subject);
  if (bySubject) return { pid: bySubject.id, person: bySubject.data };
  if (email === '') return undefined;
  const byEmail = await deps.tx.findOne<PersonDoc>(people, 'emailLower', email);
  if (!byEmail || byEmail.data.samlSubject !== null) return undefined;
  return { pid: byEmail.id, person: byEmail.data };
}

/**
 * Blocking sign-in: the tenant must belong to an active organization, the person must be found
 * by the stable SSO subject (or bound from the roster on first sign-in) and must have an active
 * roster record (an active membership or organization admin). Any failure is NOT_AUTHORIZED.
 */
// @rule R-SEC-002
// @rule R-SEC-003
// @rule R-SEC-004
// @rule R-SEC-005
// @rule R-ACC-001
export async function beforeSignIn(
  event: SignInEvent,
  deps: IdentityDeps,
): Promise<SignInDecision> {
  const { subject, email } = readEvent(event);
  const org = await deps.tx.findOne<OrgDoc>('orgs', 'ssoTenantId', event.tenantId);
  if (org?.data.status !== 'active') throw notAuthorized('This account cannot sign in here.');
  const orgId = org.id;
  const found = await findPerson(deps, orgId, subject, email);
  if (found?.person.status !== 'active') throw notAuthorized('This account cannot sign in here.');
  const memberships = await deps.tx.listMemberships(orgId, found.pid);
  const hasRecord = found.person.orgAdmin || memberships.some((m) => m.data.active);
  if (!hasRecord) throw notAuthorized('This account cannot sign in here.');
  if (found.person.samlSubject !== subject || found.person.authUid !== event.authUid) {
    const bound = { ...found.person, samlSubject: subject, authUid: event.authUid };
    deps.tx.set(personPath(orgId, found.pid), { ...bound, updatedAt: deps.now().toISOString() });
  }
  const who = { orgId, pid: found.pid, oa: found.person.orgAdmin };
  return { orgId, pid: found.pid, claims: compactClaims(who, memberships) };
}
