import type { IdentityDeps } from './ports';
import type { Ctx, Written } from './types';
export interface CreateUnitInput {
    readonly name: unknown;
}
/** Creates a unit (department) in the caller's organization; organization admins only. */
export declare function createUnit(ctx: Ctx, input: CreateUnitInput, deps: IdentityDeps): Promise<Written<{
    unitPath: string;
}>>;
/** Gives a person the unit_admin role in a unit; organization admins only. Idempotent. */
export declare function appointAdmin(ctx: Ctx, path: unknown, personId: unknown, deps: IdentityDeps): Promise<Written<{
    membershipPath: string;
}>>;
