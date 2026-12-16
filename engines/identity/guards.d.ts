import type { Ctx, Role } from './types';
/**
 * Checks that the path's organization (and unit) equal the caller's, then that the caller
 * holds the role. For `org_admin` the path is `orgs/{o}`; for a unit role it is a unit path.
 * Organization admins get no unit role by being organization admins.
 */
export declare function requireRole(ctx: Ctx, path: string, role: Role): void;
/** The part of an event the host check needs: its full path and its host IDs. */
export interface EventLike {
    readonly path: string;
    readonly hostIds: readonly string[];
}
/** Host actions: org and unit match, the caller holds `host` there and is one of the event's hosts. */
export declare function requireHostOf(ctx: Ctx, event: EventLike): void;
