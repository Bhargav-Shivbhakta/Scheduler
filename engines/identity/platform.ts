import { invalidInput, notAuthorized } from './errors';
import { requireNotOwnerRole } from './trial-owner';
import { makeEvent } from './people';
import { orgPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { AuditEntry, OrgDoc, PersonDoc, PlatformCtx, Written } from './types';
import { requireId } from './validate';

const OWNER_MAX_AGE_MS = 7 * 24 * 3_600_000;

/**
 * The platform owner is a verified account that belongs to no tenant, carries the
 * `platformOwner` claim, has a second factor, a sign-in younger than 7 days, and is listed in the
 * server-only `system/platformOwners` document. It acts only through the functions below.
 */
// @rule R-ACC-002
export async function resolvePlatformOwner(
  idToken: unknown,
  deps: IdentityDeps,
  maxAgeMs: number = OWNER_MAX_AGE_MS,
  /** Require this exact second factor (`phone` for the trial admin, T-83); any factor when unset. */
  factor?: string,
): Promise<PlatformCtx> {
  if (typeof idToken !== 'string' || idToken === '') throw notAuthorized('Please sign in.');
  const token = await deps.auth.verifyIdToken(idToken, true).catch(() => undefined);
  const have = token?.secondFactor;
  const second =
    typeof have === 'string' && have !== '' && (factor === undefined || have === factor);
  const fresh = token !== undefined && deps.now().getTime() - token.authTime * 1000 <= maxAgeMs;
  if (!token || token.platformOwner !== true || !second || !fresh) throw notAuthorized();
  if (token.tenantId !== undefined || token.orgId !== undefined) throw notAuthorized();
  const allowed = await deps.tx.get<{ uids?: unknown }>('system/platformOwners');
  const uids = Array.isArray(allowed?.uids) ? allowed.uids : [];
  if (!uids.includes(token.uid)) throw notAuthorized();
  return { uid: token.uid };
}

export interface ActivateInput {
  readonly agreementSignedAt: unknown;
  readonly hecvatRef: unknown;
}

function audit(owner: PlatformCtx, action: string, target: string, after: unknown, at: Date) {
  const entry: AuditEntry = {
    actorId: owner.uid,
    action,
    target,
    before: null,
    after,
    at: at.toISOString(),
  };
  return entry;
}

/**
 * Switches an organization to production status. Refuses unless the data agreement date and the
 * HECVAT reference are given (R-PRV-017); audited.
 */
// @rule R-PRV-017
export async function activateOrg(
  owner: PlatformCtx,
  orgId: unknown,
  input: ActivateInput,
  deps: IdentityDeps,
): Promise<Written<{ orgId: string }>> {
  const id = requireId(orgId, 'organization');
  const signed =
    typeof input?.agreementSignedAt === 'string' ? new Date(input.agreementSignedAt) : null;
  const ref = typeof input?.hecvatRef === 'string' ? input.hecvatRef.trim() : '';
  if (!signed || Number.isNaN(signed.getTime()))
    throw invalidInput('The agreement date is required.');
  if (ref === '' || ref.length > 120) throw invalidInput('The HECVAT reference is required.');
  const org = await deps.tx.get<OrgDoc>(orgPath(id));
  if (!org) throw invalidInput('That organization does not exist.');
  await requireOwnerSmsOff(org, deps);
  const next = { ...org, status: 'active' as const, agreementSignedAt: signed, hecvatRef: ref };
  deps.tx.set(orgPath(id), next);
  const entry = audit(
    owner,
    'org.activate',
    orgPath(id),
    { agreementSignedAt: signed, hecvatRef: ref },
    deps.now(),
  );
  return { value: { orgId: id }, audit: [entry], events: [] };
}

/**
 * TR-18 (R-ACC-026): SMS is allowed for the owner only during the trial. Where a trial gate exists
 * on this project, a non-trial organization cannot be activated until the owner has moved to an
 * authenticator app and turned SMS off (`system/trialGate.ownerSmsOffAt`, set by the bootstrap).
 */
// @rule R-ACC-026
async function requireOwnerSmsOff(org: OrgDoc, deps: IdentityDeps): Promise<void> {
  if (org.kind === 'trial') return;
  const gate = await deps.tx.get<{ ownerSmsOffAt?: unknown }>('system/trialGate');
  if (gate !== undefined && typeof gate.ownerSmsOffAt !== 'string')
    throw invalidInput('Turn SMS off for the platform owner before activating this organization.');
}

/** Sets or clears the organization-admin flag; platform owner only, audited, tokens revoked. */
async function setOrgAdmin(
  owner: PlatformCtx,
  orgId: unknown,
  personId: unknown,
  flag: boolean,
  deps: IdentityDeps,
): Promise<Written<{ changed: boolean }>> {
  const o = requireId(orgId, 'organization');
  const pid = requireId(personId, 'person');
  const person = await deps.tx.get<PersonDoc>(personPath(o, pid));
  if (person?.status !== 'active') throw invalidInput('That person is not in this organization.');
  if (person.orgAdmin === flag) return { value: { changed: false }, audit: [], events: [] };
  if (flag) await requireNotOwnerRole(deps, o, pid, 'org_admin');
  const at = deps.now();
  const next = {
    ...person,
    orgAdmin: flag,
    tokensValidAfter: at,
    updatedAt: at.toISOString(),
    updatedBy: owner.uid,
  };
  deps.tx.set(personPath(o, pid), next);
  const uid = person.authUid;
  if (uid !== null) deps.afterCommit(() => deps.auth.revokeRefreshTokens(uid));
  const action = flag ? 'orgAdmin.grant' : 'orgAdmin.revoke';
  const events = [makeEvent(deps, 'orgAdmin.changed', { orgId: o, personId: pid, orgAdmin: flag })];
  return {
    value: { changed: true },
    audit: [audit(owner, action, personPath(o, pid), { orgAdmin: flag }, at)],
    events,
  };
}

// @rule R-ACC-003
export const grantOrgAdmin = (o: PlatformCtx, org: unknown, pid: unknown, d: IdentityDeps) =>
  setOrgAdmin(o, org, pid, true, d);

// @rule R-ACC-003
export const revokeOrgAdmin = (o: PlatformCtx, org: unknown, pid: unknown, d: IdentityDeps) =>
  setOrgAdmin(o, org, pid, false, d);
