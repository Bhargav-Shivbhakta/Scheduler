import type { IdentityDeps } from './ports';
import type { Ctx, Written } from './types';
export interface RemovalResult {
    /** True when the membership was active and is now closed. */
    readonly removed: boolean;
    /** True when the person has no active membership left and is now removed from the organization. */
    readonly personRemoved: boolean;
}
/**
 * Closes a person's membership in a unit. Tokens are invalidated at once (`tokensValidAfter`,
 * refresh tokens revoked) so no action succeeds after removal; the person is removed from the
 * organization when no active membership is left. Emits `membership.changed` (the Booking
 * consumer releases future claims from it) and, for a last membership, `person.removed`.
 */
export declare function releaseOnRemoval(ctx: Ctx, unitPath: string, personId: unknown, deps: IdentityDeps): Promise<Written<RemovalResult>>;
