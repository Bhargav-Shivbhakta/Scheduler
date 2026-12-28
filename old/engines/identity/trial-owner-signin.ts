import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import { OWNER_SCOPE } from './trial-link';
import { requireFreshLink } from './trial-signin';
import { PLATFORM_OWNERS_PATH, requireOwnerListHealthy } from './trial-owner';
import type { AuditEntry } from './types';

/** The project-level (no tenant) sign-in the platform owner uses for the tester admin (T-83). */
export interface OwnerSignInEvent {
  readonly tenantId: unknown;
  readonly authUid: string;
  readonly signInMethod: string;
  readonly email: unknown;
  readonly emailVerified: boolean;
}

export interface OwnerSignInDecision {
  readonly claims: { readonly platformOwner: true };
  readonly audit: readonly AuditEntry[];
}

/**
 * Blocking sign-in for the platform owner, outside any tenant. Only the owner's own SDSU address
 * (its HMAC from `PLATFORM_OWNER_SDSU_EMAIL`) by a fresh email link gets in; every other address
 * gets `NOT_ON_ROSTER`, the same answer as an unlisted tester. The server, never the client, then
 * records the uid in `system/platformOwners.uids` and returns the `platformOwner` claim. A second
 * factor is not needed to sign in (none could be enrolled yet); `trialAdmin.*` needs a phone
 * factor in the ID token (R-ACC-002). Each sign-in is audited.
 */
// @rule R-ACC-023
export async function beforeOwnerSignIn(
  event: OwnerSignInEvent,
  cfg: { readonly pepper: string; readonly auditTarget: string },
  deps: IdentityDeps,
): Promise<OwnerSignInDecision> {
  const none = event.tenantId === undefined || event.tenantId === null || event.tenantId === '';
  const email = normalizeSdsuEmail(event.email);
  if (!none || email === undefined || event.emailVerified !== true || !event.authUid)
    throw new TrialRefusal('WRONG_ACCOUNT');
  if (event.signInMethod !== 'emailLink') throw new TrialRefusal('WRONG_ACCOUNT');
  await requireOwnerListHealthy(deps, cfg.pepper);
  const doc = await deps.tx.get<Record<string, unknown>>(PLATFORM_OWNERS_PATH);
  const list = Array.isArray(doc?.['testerEmailHmacs']) ? doc['testerEmailHmacs'] : [];
  const hmac = emailHmac(cfg.pepper, email);
  if (!list.includes(hmac)) throw new TrialRefusal('NOT_ON_ROSTER');
  await requireFreshLink(OWNER_SCOPE, hmac, deps);
  const uids = Array.isArray(doc?.['uids']) ? (doc['uids'] as string[]) : [];
  if (!uids.includes(event.authUid))
    deps.tx.set(PLATFORM_OWNERS_PATH, { ...doc, uids: [...uids, event.authUid] });
  const audit: AuditEntry = {
    actorId: event.authUid,
    action: 'owner.signIn',
    target: cfg.auditTarget,
    before: null,
    after: { role: 'platform_owner' },
    at: deps.now().toISOString(),
  };
  return { claims: { platformOwner: true }, audit: [audit] };
}
