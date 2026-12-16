import { type MfaEvidence } from './mfa';
import type { IdentityDeps } from './ports';
import type { AuditEntry, Claims } from './types';
/** One entry of the user's provider data: the provider's ID and the user's ID at that provider. */
export interface ProviderEntry {
    readonly providerId: string;
    readonly uid: string;
}
/** What the sign-in blocking function receives, already normalised by the composition root. */
export interface SignInEvent extends Pick<MfaEvidence, 'amr'> {
    readonly tenantId: string;
    readonly authUid: string;
    /** The provider the user signed in with (for example `saml.alpha-idp`, or `password`). */
    readonly signInProviderId: string;
    readonly providers: readonly ProviderEntry[];
    /** SAML attributes or OIDC claims released by the provider. */
    readonly attributes: Readonly<Record<string, unknown>>;
    /** The email the IdP asserted. */
    readonly email: string;
}
export interface SignInDecision {
    readonly orgId: string;
    readonly pid: string;
    readonly claims: Claims;
    readonly audit: readonly AuditEntry[];
}
/**
 * Blocking sign-in. The sign-in provider must be exactly the organization's configured SAML or
 * OIDC provider; the subject comes from that provider's entry or the configured attribute; the
 * person needs an active roster record. Any failure is NOT_AUTHORIZED with the same message.
 * The first binding of subject to person is audited (R-SEC-004).
 */
export declare function beforeSignIn(event: SignInEvent, deps: IdentityDeps): Promise<SignInDecision>;
