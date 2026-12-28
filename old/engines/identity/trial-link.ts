import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import type { DocTx } from './ports';
import { PLATFORM_OWNERS_PATH } from './trial-owner';
import type { OrgDoc } from './types';

const MINUTE = 60_000;
export const LINK_VALID_MS = 60 * MINUTE;
const WINDOW_SHORT_MS = 15 * MINUTE;
const WINDOW_DAY_MS = 24 * 60 * MINUTE;
export const LIMITS = { perAddress15m: 3, perAddressDay: 10, perTenantDay: 50 } as const;

/** Where a link send is recorded: by the org (or `platform` for the owner) and the HMAC, so one org's purge never touches another's. */
export const OWNER_SCOPE = 'platform';
export const linkSendsPath = (scope: string, hmac: string): string =>
  `system/trialLinkSends/${scope}_${hmac}`;
export const TENANT_SENDS_PATH = 'system/trialLinkTenant';
export const allowPath = (orgId: string, hmac: string): string =>
  `orgs/${orgId}/trialAllow/${hmac}`;

export interface SendsDoc {
  /** Epoch milliseconds of recent sends, newest last; pruned to the last 24 hours. */
  readonly sends: readonly number[];
  readonly lastSentAt: string;
  /** Firestore TTL field: the record disappears 24 hours after the last send. */
  readonly expiresAt: Date;
}

export interface EmailSendEvent {
  readonly emailType: string;
  readonly email: unknown;
  readonly tenantId: unknown;
}

const recent = (sends: readonly number[], now: number, span: number) =>
  sends.filter((t) => t <= now && now - t < span);

/** Minutes until the oldest send in `used` leaves its window; at least 1. */
function waitMinutes(used: readonly number[], now: number, span: number): number {
  const oldest = Math.min(...used);
  return Math.max(1, Math.ceil((oldest + span - now) / MINUTE));
}

/** Pure rate-limit decision for one address: 3 per 15 minutes, 10 per day. */
// @rule R-SEC-064
export function addressWait(sends: readonly number[], now: number): number {
  const short = recent(sends, now, WINDOW_SHORT_MS);
  if (short.length >= LIMITS.perAddress15m) return waitMinutes(short, now, WINDOW_SHORT_MS);
  const day = recent(sends, now, WINDOW_DAY_MS);
  if (day.length >= LIMITS.perAddressDay) return waitMinutes(day, now, WINDOW_DAY_MS);
  return 0;
}

/** A link is valid for 60 minutes after the latest send; exactly 60:00 counts as expired. */
// @rule R-SEC-064
export function linkExpired(lastSentAtMs: number, now: number): boolean {
  return (
    !Number.isFinite(lastSentAtMs) || lastSentAtMs > now || now - lastSentAtMs >= LINK_VALID_MS
  );
}

interface Ctx {
  readonly tx: DocTx;
  readonly now: () => Date;
  readonly pepper: string;
  readonly tenantId: string;
}

async function findTrialOrg(tx: DocTx, tenantId: string) {
  const found = await tx.findOne<OrgDoc>('orgs', 'ssoTenantId', tenantId);
  return found?.data.kind === 'trial' && found.data.signInMode === 'trial_sdsu' ? found : undefined;
}

const noTenant = (id: unknown): boolean => id === undefined || id === null || id === '';

/** The scope a send counts against, or a refusal: the trial's own org, or the platform owner. */
async function scopeOf(event: EmailSendEvent, hmac: string, c: Ctx): Promise<string> {
  if (noTenant(event.tenantId)) {
    // A project-level link goes only to the platform owner's address (T-83); everyone else gets the
    // same refusal as an unlisted tester, so the answer says nothing about who the owner is.
    const owners = await c.tx.get<{ testerEmailHmacs?: unknown }>(PLATFORM_OWNERS_PATH);
    const list = Array.isArray(owners?.testerEmailHmacs) ? owners.testerEmailHmacs : [];
    if (!list.includes(hmac)) throw new TrialRefusal('NOT_ON_ROSTER');
    return OWNER_SCOPE;
  }
  if (event.tenantId !== c.tenantId || c.tenantId === '') throw new TrialRefusal('WRONG_ACCOUNT');
  const org = await findTrialOrg(c.tx, c.tenantId);
  const listed = org ? await c.tx.get<{ active?: boolean }>(allowPath(org.id, hmac)) : undefined;
  if (!org || listed?.active !== true) throw new TrialRefusal('NOT_ON_ROSTER');
  return org.id;
}

/**
 * Runs before Firebase sends a sign-in email. Refuses (so nothing is sent) unless the type is
 * the email-link type, the address is exactly `@sdsu.edu`, and either the tenant is the trial
 * tenant with the address's HMAC on the org's allow-list, or there is no tenant and the HMAC is
 * the platform owner's (R-ACC-023). An unlisted address is refused before any counter changes, so
 * strangers cannot use up the daily cap. Then the rate limits apply and the send is recorded
 * under the scope and HMAC, never the address.
 */
// @rule R-SEC-063
// @rule R-SEC-064
export async function checkEmailSend(event: EmailSendEvent, c: Ctx): Promise<void> {
  const email = normalizeSdsuEmail(event?.email);
  if (event?.emailType !== 'EMAIL_SIGN_IN' || email === undefined)
    throw new TrialRefusal('WRONG_ACCOUNT');
  const hmac = emailHmac(c.pepper, email);
  const scope = await scopeOf(event, hmac, c);
  const now = c.now().getTime();
  const key = linkSendsPath(scope, hmac);
  const own = await c.tx.get<SendsDoc>(key);
  const wait = addressWait(own?.sends ?? [], now);
  if (wait > 0) throw new TrialRefusal('RATE_LIMITED', wait);
  const tenant =
    scope === OWNER_SCOPE
      ? undefined
      : await c.tx.get<{ sends: readonly number[] }>(TENANT_SENDS_PATH);
  const day = recent(tenant?.sends ?? [], now, WINDOW_DAY_MS);
  if (scope !== OWNER_SCOPE && day.length >= LIMITS.perTenantDay)
    throw new TrialRefusal('RATE_LIMITED', waitMinutes(day, now, WINDOW_DAY_MS), true);
  const keep = (own?.sends ?? []).filter((t) => now - t < WINDOW_DAY_MS);
  c.tx.set(key, {
    sends: [...keep, now],
    lastSentAt: new Date(now).toISOString(),
    expiresAt: new Date(now + WINDOW_DAY_MS),
  });
  if (scope !== OWNER_SCOPE) c.tx.set(TENANT_SENDS_PATH, { sends: [...day, now] });
}
