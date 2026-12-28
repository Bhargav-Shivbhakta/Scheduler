import { compactClaims } from './claims';
import { emailIndexPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { SignInDecision } from './signin';
import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import { allowPath, linkExpired, linkSendsPath, type SendsDoc } from './trial-link';
import { requireTrialSignIn, type RuntimeEnv } from './trial-org';
import type { AuditEntry, OrgDoc, PersonDoc } from './types';

/** What the trial blocking sign-in needs from the Identity Platform event, as plain data. */
export interface TrialSignInEvent {
  readonly tenantId: string;
  readonly authUid: string;
  /** `emailLink`, `microsoft.com`, `password` and so on. */
  readonly signInMethod: string;
  readonly email: unknown;
  readonly emailVerified: boolean;
  /** `tid` claim of a Microsoft sign-in; the server compares it, never the client's parameter. */
  readonly microsoftTid?: unknown;
}

export interface TrialSignInConfig {
  readonly pepper: string;
  /** The trial org's ID: the org found by tenant must be this one, never any org by tenant alone. */
  readonly orgId?: string;
  readonly env: RuntimeEnv;
}

/** Microsoft needs the IT approval row (TR-8) and the SDSU tenant ID in `tid` (R-SEC-065). */
// @rule R-SEC-065
function requireMicrosoft(org: OrgDoc, event: TrialSignInEvent): void {
  const ref = org.microsoftItApprovalRef;
  const tenant = org.microsoftTenantId;
  const approved = typeof ref === 'string' && /^P-\d{1,4}$/.test(ref);
  const same = typeof tenant === 'string' && tenant !== '' && event.microsoftTid === tenant;
  if (!approved || !same) throw new TrialRefusal('WRONG_ACCOUNT');
}

export async function requireFreshLink(
  scope: string,
  hmac: string,
  deps: IdentityDeps,
): Promise<void> {
  const sent = await deps.tx.get<SendsDoc>(linkSendsPath(scope, hmac));
  const last = typeof sent?.lastSentAt === 'string' ? Date.parse(sent.lastSentAt) : NaN;
  if (linkExpired(last, deps.now().getTime())) throw new TrialRefusal('LINK_EXPIRED');
}

/**
 * Blocking sign-in for the trial tenant. Only the email link (or an approved Microsoft tenant)
 * works; password is refused. The link must be under 60 minutes old, measured in UTC milliseconds
 * from the latest send. The subject is `email:<address>`, so both methods reach one person.
 */
// @rule R-SEC-064
// @rule R-PRV-032
export async function beforeTrialSignIn(
  event: TrialSignInEvent,
  cfg: TrialSignInConfig,
  deps: IdentityDeps,
): Promise<SignInDecision> {
  const found = await deps.tx.findOne<OrgDoc>('orgs', 'ssoTenantId', String(event?.tenantId ?? ''));
  if (found?.data.kind !== 'trial' || found.data.signInMode !== 'trial_sdsu')
    throw new TrialRefusal('WRONG_ACCOUNT');
  if (cfg.orgId !== undefined && cfg.orgId !== '' && found.id !== cfg.orgId)
    throw new TrialRefusal('WRONG_ACCOUNT');
  requireTrialSignIn(found.data, cfg.env, deps.now());
  const email = normalizeSdsuEmail(event.email);
  if (email === undefined || event.emailVerified !== true || !event.authUid)
    throw new TrialRefusal('WRONG_ACCOUNT');
  if (event.signInMethod === 'microsoft.com') requireMicrosoft(found.data, event);
  else if (event.signInMethod !== 'emailLink') throw new TrialRefusal('WRONG_ACCOUNT');
  const hmac = emailHmac(cfg.pepper, email);
  if (event.signInMethod === 'emailLink') await requireFreshLink(found.id, hmac, deps);
  return bindTester(found.id, { email, hmac, event }, deps);
}

async function bindTester(
  orgId: string,
  who: { email: string; hmac: string; event: TrialSignInEvent },
  deps: IdentityDeps,
): Promise<SignInDecision> {
  const { email, hmac, event } = who;
  const authUid = event.authUid;
  const listed = await deps.tx.get<{ active?: boolean }>(allowPath(orgId, hmac));
  const index =
    listed?.active === true
      ? await deps.tx.get<{ pid: string }>(emailIndexPath(orgId, hmac))
      : undefined;
  const person = index ? await deps.tx.get<PersonDoc>(personPath(orgId, index.pid)) : undefined;
  if (!index || person?.status !== 'active') throw new TrialRefusal('NOT_ON_ROSTER');
  const memberships = await deps.tx.listMemberships(orgId, index.pid);
  if (!memberships.some((m) => m.data.active)) throw new TrialRefusal('NOT_ON_ROSTER');
  const now = deps.now();
  const subject = `email:${email}`;
  const first = person.samlSubject !== subject;
  deps.tx.set(personPath(orgId, index.pid), {
    ...person,
    samlSubject: subject,
    authUid,
    lastActiveAt: now,
    updatedAt: now.toISOString(),
  });
  // Sign-in never needs a factor (nobody could enrol one). Host and unit_admin only work in a
  // session whose ID token shows an SMS second factor; the server checks that on every callable.
  const claims = compactClaims({ orgId, pid: index.pid, oa: false }, memberships);
  const audit = first ? [bindingAudit(orgId, index.pid, now)] : [];
  return { orgId, pid: index.pid, claims, audit };
}

function bindingAudit(orgId: string, pid: string, at: Date): AuditEntry {
  return {
    actorId: pid,
    action: 'signin.bindSubject',
    target: personPath(orgId, pid),
    before: null,
    after: { subject: 'email' },
    at: at.toISOString(),
  };
}
