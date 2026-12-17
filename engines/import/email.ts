const EMAIL = /^[a-z0-9._%+-]{1,64}@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/;

export type EmailCheck = 'ok' | 'invalid' | 'domain';

/** Valid shape and a domain on the organization's allow-list (I9-10); lower-cased. */
export function checkEmail(
  raw: string,
  domains: readonly string[],
): { readonly result: EmailCheck; readonly email: string } {
  const email = raw.trim().toLowerCase();
  const m = email.length <= 254 ? EMAIL.exec(email) : null;
  if (m === null) return { result: 'invalid', email };
  const domain = m[1] as string;
  const allowed = domains.some((d) => domain === d || domain.endsWith(`.${d}`));
  return { result: allowed ? 'ok' : 'domain', email };
}
