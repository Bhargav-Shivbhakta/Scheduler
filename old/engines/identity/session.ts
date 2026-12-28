import { effectiveRoles, isRecordsOnly } from './access-window';
import { mfaEvidenceOf, hasMfa, withoutAdminRoles, withoutTrialPrivileged } from './mfa';
import { notAuthorized, sessionExpired } from './errors';
import { orgPath, personPath } from './paths';
import { requireTrialNotice } from './trial-notice';
import type { IdentityDeps, VerifiedToken } from './ports';
import type { Ctx, OrgDoc, PersonDoc, UnitRole } from './types';

const HOUR_MS = 3_600_000;
const TOUCH_MS = 15 * 60_000;
const DEFAULT_IDLE_HOURS = 12;
const DEFAULT_MAX_DAYS = 7;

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

/** Fails closed: the token must belong to this organization's tenant and to the bound user. */
function checkIdentity(
  token: VerifiedToken,
  org: OrgDoc | undefined,
  person: PersonDoc | undefined,
  recordsOnly: boolean,
) {
  // A removed person may still sign in to their own records for 30 days after access ended (R-ACC-038).
  const personOk = person?.status === 'active' || (recordsOnly && person?.status === 'removed');
  if (org?.status !== 'active' || !personOk) throw notAuthorized();
  if (token.tenantId !== org.ssoTenantId) throw notAuthorized();
  if (person.authUid === null || person.authUid !== token.uid) throw notAuthorized();
  if (token.authTime * 1000 < person.tokensValidAfter.getTime())
    throw notAuthorized('Please sign in again.');
}

/** 12 hours idle and 7 days in total by default; organizations may change both. */
// @rule R-SEC-007
function checkExpiry(token: VerifiedToken, org: OrgDoc, person: PersonDoc, now: Date): void {
  const maxMs = (org.sessionMaxDays ?? DEFAULT_MAX_DAYS) * 24 * HOUR_MS;
  const idleMs = (org.sessionIdleHours ?? DEFAULT_IDLE_HOURS) * HOUR_MS;
  if (now.getTime() - token.authTime * 1000 > maxMs) throw sessionExpired();
  const last = person.lastActiveAt?.getTime() ?? 0;
  if (now.getTime() - last > idleMs) throw sessionExpired();
}

function touch(person: PersonDoc, path: string, deps: IdentityDeps): void {
  const now = deps.now();
  const last = person.lastActiveAt?.getTime() ?? 0;
  if (now.getTime() - last >= TOUCH_MS) deps.tx.set(path, { ...person, lastActiveAt: now });
}

export interface SessionOptions {
  /** Only `trial.acknowledge` and `devices.unregister` set this (R-ACC-020). */
  readonly skipTrialNotice?: boolean;
}

/**
 * In a trial org only an SMS second factor in the ID token counts (`firebase.sign_in_second_factor`
 * is `phone`); a custom `mfa` claim or an IdP value is never trusted there (R-SEC-068).
 */
// @rule R-SEC-068
function hasSessionMfa(org: OrgDoc, token: VerifiedToken): boolean {
  return org.kind === 'trial' ? token.secondFactor === 'phone' : hasMfa(org, mfaEvidenceOf(token));
}

/** The session of someone with no second factor: admin roles (and, in a trial, host) withheld. */
function withheldCtx(
  org: OrgDoc,
  who: { orgId: string; pid: string },
  orgAdmin: boolean,
  units: Record<string, readonly UnitRole[]>,
): Ctx {
  if (org.kind === 'trial') {
    const t = withoutTrialPrivileged(units);
    const base = { ...who, oa: false, units: t.units, mfaRequired: t.removed || orgAdmin };
    return t.removed ? { ...base, withheldRoles: t.withheld } : base;
  }
  const stripped = withoutAdminRoles(units);
  return { ...who, oa: false, units: stripped.units, mfaRequired: stripped.removed || orgAdmin };
}

async function build(token: VerifiedToken, deps: IdentityDeps, opts: SessionOptions): Promise<Ctx> {
  const { orgId, pid } = token;
  if (typeof orgId !== 'string' || typeof pid !== 'string')
    throw notAuthorized('Please sign in again.');
  const org = await deps.tx.get<OrgDoc>(orgPath(orgId));
  const path = personPath(orgId, pid);
  const person = await deps.tx.get<PersonDoc>(path);
  const memberships = await deps.tx.listMemberships(orgId, pid);
  const nowMs = deps.now().getTime();
  const recordsOnly = isRecordsOnly(memberships, nowMs) && person?.orgAdmin !== true;
  checkIdentity(token, org, person, recordsOnly);
  if (!org || !person) throw notAuthorized();
  checkExpiry(token, org, person, deps.now());
  requireTrialNotice(org, person, deps.now(), opts.skipTrialNotice === true);
  touch(person, path, deps);
  const units: Record<string, readonly UnitRole[]> = {};
  for (const m of memberships) {
    const roles = effectiveRoles(m.data, nowMs);
    if (roles.length > 0) units[m.unitId] = roles;
  }
  if (recordsOnly) return { orgId, pid, oa: false, units: {}, recordsOnly: true };
  if (hasSessionMfa(org, token)) return { orgId, pid, oa: person.orgAdmin, units };
  return withheldCtx(org, { orgId, pid }, person.orgAdmin, units);
}

/**
 * Builds `ctx` from the verified ID token and the membership documents, which are the source
 * of truth; token claims only identify the person. Rejects removed people, other tenants, old
 * tokens and expired sessions. Admin roles need a multi-factor sign-in (R-SEC-006).
 */
// @rule R-SEC-009
// @rule R-SEC-006
// @rule R-SEC-007
export async function resolveSession(
  idToken: unknown,
  deps: IdentityDeps,
  opts: SessionOptions = {},
): Promise<Ctx> {
  return build(await verify(idToken, deps, false), deps, opts);
}

/** Same as `resolveSession` but also asks the auth provider whether the token was revoked. */
// @rule R-SEC-009
export async function resolveSessionChecked(
  idToken: unknown,
  deps: IdentityDeps,
  opts: SessionOptions = {},
): Promise<Ctx> {
  return build(await verify(idToken, deps, true), deps, opts);
}
