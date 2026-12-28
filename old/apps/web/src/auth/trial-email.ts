const SDSU_EMAIL = /^[a-z0-9._%+-]+@sdsu\.edu$/;

/**
 * The address the sign-in screen accepts: trimmed, lowercased, exactly `@sdsu.edu` (no subdomain,
 * no look-alike). Anything else is WRONG_ACCOUNT before any request is made. The server checks
 * again before any email is sent (R-SEC-063).
 */
// @rule R-SEC-063
export function parseSdsuEmail(raw: string): string | undefined {
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && SDSU_EMAIL.test(email) ? email : undefined;
}

/** The send step treats NOT_ON_ROSTER exactly like success, so the screen is the same for everyone (checklist 46). */
// @rule R-SEC-063
export function sendOutcome(
  code: string | undefined,
): 'sent' | 'RATE_LIMITED' | 'WRONG_ACCOUNT' | 'FAILED' {
  if (code === undefined || code === 'NOT_ON_ROSTER') return 'sent';
  if (code === 'RATE_LIMITED' || code === 'WRONG_ACCOUNT') return code;
  return 'FAILED';
}
