import { createHmac } from 'node:crypto';

const SDSU_EMAIL = /^[a-z0-9._%+-]{1,64}@sdsu\.edu$/;

/**
 * The verified-form address: trimmed and lowercased, exactly `@sdsu.edu` (no subdomain, no
 * look-alike), or undefined. Used by the client, the blocking functions and the tester admin.
 */
// @rule R-SEC-063
export function normalizeSdsuEmail(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length > 254) return undefined;
  const email = raw.trim().toLowerCase();
  return SDSU_EMAIL.test(email) ? email : undefined;
}

/** `HMAC-SHA256(pepper, email)` as hex. The email itself is never stored in the send records. */
export function emailHmac(pepper: unknown, email: string): string {
  if (typeof pepper !== 'string' || pepper.length < 16) throw new Error('pepper is not set');
  return createHmac('sha256', pepper).update(email).digest('hex');
}
