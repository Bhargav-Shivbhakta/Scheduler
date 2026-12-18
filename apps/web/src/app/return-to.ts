/**
 * Where to go after sign-in (SI-15). Only an internal hash path such as `#/notices/u1/e1` is kept:
 * no scheme, no host, no `//`, no query and nothing outside the characters of our own routes. It is
 * kept in memory only (never in storage or in the address) and is given out once.
 */
const INTERNAL = /^#\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+){0,3}$/;
/** The walk-in's confirm page: a full offering path and a term (R-EXM-045), nothing else this long. */
const CONFIRM =
  /^#\/confirm\/orgs\/[\w-]{1,64}\/units\/[\w-]{1,64}\/offerings\/[\w-]{1,64}\/[\w-]{1,64}$/;
const NEVER = ['#/signin', '#/exams'];

let pending: string | undefined;

// @rule R-UX-056
export const isInternalReturn = (hash: unknown): hash is string =>
  typeof hash === 'string' &&
  hash.length <= 200 &&
  (INTERNAL.test(hash) || CONFIRM.test(hash)) &&
  !NEVER.includes(hash);

export function rememberReturn(hash: unknown): void {
  if (isInternalReturn(hash)) pending = hash;
}

/** Gives the remembered place back once, then forgets it. */
export function takeReturn(): string | undefined {
  const out = pending;
  pending = undefined;
  return out;
}

export function clearReturn(): void {
  pending = undefined;
}
