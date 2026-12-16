import type { IdentityDeps } from './ports';
import type { Ctx } from './types';
/**
 * Builds `ctx` from the verified ID token and the membership documents, which are the source
 * of truth; token claims only identify the person. Rejects removed people, other tenants, old
 * tokens and expired sessions. Admin roles need a multi-factor sign-in (R-SEC-006).
 */
export declare function resolveSession(idToken: unknown, deps: IdentityDeps): Promise<Ctx>;
/** Same as `resolveSession` but also asks the auth provider whether the token was revoked. */
export declare function resolveSessionChecked(idToken: unknown, deps: IdentityDeps): Promise<Ctx>;
