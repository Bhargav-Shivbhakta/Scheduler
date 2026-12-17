import { TrialRefusal } from './trial-errors';
import { emailHmac, normalizeSdsuEmail } from './trial-email';
import type { DocTx } from './ports';
import type { OrgDoc } from './types';

const MINUTE = 60_000;
export const LINK_VALID_MS = 60 * MINUTE;
const WINDOW_SHORT_MS = 15 * MINUTE;
const WINDOW_DAY_MS = 24 * 60 * MINUTE;
export const LIMITS = { perAddress15m: 3, perAddressDay: 10, perTenantDay: 50 } as const;

export const linkSendsPath = (hmac: string): string => `system/trialLinkSends/${hmac}`;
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

/**
 * Runs before Firebase sends a sign-in email. Refuses (so nothing is sent) unless the type is
 * the email-link type, the tenant is the trial tenant, the address is exactly `@sdsu.edu` and its
 * HMAC is on the org's allow-list. An unlisted address is refused before any counter changes, so
 * strangers cannot use up the tenant's daily cap. Then the rate limits apply and the send is
 * recorded under the HMAC, never the address.
 */
// @rule R-SEC-063
// @rule R-SEC-064
export async function checkEmailSend(event: EmailSendEvent, c: Ctx): Promise<void> {
  const email = normalizeSdsuEmail(event?.email);
  if (event?.emailType !== 'EMAIL_SIGN_IN' || email === undefined)
    throw new TrialRefusal('WRONG_ACCOUNT');
  if (event.tenantId !== c.tenantId || c.tenantId === '') throw new TrialRefusal('WRONG_ACCOUNT');
  const hmac = emailHmac(c.pepper, email);
  const org = await findTrialOrg(c.tx, c.tenantId);
  const listed = org ? await c.tx.get<{ active?: boolean }>(allowPath(org.id, hmac)) : undefined;
  if (!org || listed?.active !== true) throw new TrialRefusal('NOT_ON_ROSTER');
  const now = c.now().getTime();
  const own = await c.tx.get<SendsDoc>(linkSendsPath(hmac));
  const wait = addressWait(own?.sends ?? [], now);
  if (wait > 0) throw new TrialRefusal('RATE_LIMITED', wait);
  const tenant = await c.tx.get<{ sends: readonly number[] }>(TENANT_SENDS_PATH);
  const day = recent(tenant?.sends ?? [], now, WINDOW_DAY_MS);
  if (day.length >= LIMITS.perTenantDay)
    throw new TrialRefusal('RATE_LIMITED', waitMinutes(day, now, WINDOW_DAY_MS), true);
  const keep = (own?.sends ?? []).filter((t) => now - t < WINDOW_DAY_MS);
  c.tx.set(linkSendsPath(hmac), {
    sends: [...keep, now],
    lastSentAt: new Date(now).toISOString(),
    expiresAt: new Date(now + WINDOW_DAY_MS),
  });
  c.tx.set(TENANT_SENDS_PATH, { sends: [...day, now] });
}
