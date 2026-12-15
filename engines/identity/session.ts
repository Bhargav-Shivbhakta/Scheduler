import { notAuthorized } from './errors';
import { orgPath, personPath } from './paths';
import type { IdentityDeps, VerifiedToken } from './ports';
import type { Ctx, OrgDoc, PersonDoc, UnitRole } from './types';

async function verify(
  idToken: unknown,
  deps: IdentityDeps,
  check: boolean,
): Promise<VerifiedToken> {
  if (typeof idToken !== 'string' || idToken === '') throw notAuthorized('Please sign in.');
  try {
    return await deps.auth.verifyIdToken(idToken, check);
  } catch {
    throw notAuthorized('Please sign in again.');
  }
}

async function build(token: VerifiedToken, deps: IdentityDeps): Promise<Ctx> {
  const { orgId, pid } = token;
  if (typeof orgId !== 'string' || typeof pid !== 'string')
    throw notAuthorized('Please sign in again.');
  const org = await deps.tx.get<OrgDoc>(orgPath(orgId));
  const person = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
  if (org?.status !== 'active' || person?.status !== 'active') throw notAuthorized();
  if (person.authUid !== null && person.authUid !== token.uid) throw notAuthorized();
  if (token.authTime * 1000 < Date.parse(person.tokensValidAfter))
    throw notAuthorized('Please sign in again.');
  const memberships = await deps.tx.listMemberships(orgId, pid);
  const units: Record<string, readonly UnitRole[]> = {};
  for (const m of memberships) if (m.data.active) units[m.unitId] = m.data.roles;
  return { orgId, pid, oa: person.orgAdmin, units };
}

/**
 * Builds `ctx` from the verified ID token and the membership documents, which are the source
 * of truth; token claims only identify the person. Rejects removed people and old tokens.
 */
// @rule R-SEC-009
export async function resolveSession(idToken: unknown, deps: IdentityDeps): Promise<Ctx> {
  return build(await verify(idToken, deps, false), deps);
}

/** Same as `resolveSession` but also asks the auth provider whether the token was revoked. */
// @rule R-SEC-009
export async function resolveSessionChecked(idToken: unknown, deps: IdentityDeps): Promise<Ctx> {
  return build(await verify(idToken, deps, true), deps);
}
