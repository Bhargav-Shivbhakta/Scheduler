import type { IdentityDeps } from './ports';
import type { PlatformCtx, Written } from './types';
/**
 * The platform owner is a verified account that belongs to no tenant, carries the
 * `platformOwner` claim, has a second factor, a sign-in younger than 7 days, and is listed in the
 * server-only `system/platformOwners` document. It acts only through the functions below.
 */
export declare function resolvePlatformOwner(idToken: unknown, deps: IdentityDeps): Promise<PlatformCtx>;
export interface ActivateInput {
    readonly agreementSignedAt: unknown;
    readonly hecvatRef: unknown;
}
/**
 * Switches an organization to production status. Refuses unless the data agreement date and the
 * HECVAT reference are given (R-PRV-017); audited.
 */
export declare function activateOrg(owner: PlatformCtx, orgId: unknown, input: ActivateInput, deps: IdentityDeps): Promise<Written<{
    orgId: string;
}>>;
export declare const grantOrgAdmin: (o: PlatformCtx, org: unknown, pid: unknown, d: IdentityDeps) => Promise<Written<{
    changed: boolean;
}>>;
export declare const revokeOrgAdmin: (o: PlatformCtx, org: unknown, pid: unknown, d: IdentityDeps) => Promise<Written<{
    changed: boolean;
}>>;
