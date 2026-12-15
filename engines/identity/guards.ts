import { mfaRequired, notAuthorized } from './errors';
import { parseOrgPath, parseUnitPath } from './paths';
import type { Ctx, Role } from './types';

/**
 * Checks that the path's organization (and unit) equal the caller's, then that the caller
 * holds the role. For `org_admin` the path is `orgs/{o}`; for a unit role it is a unit path.
 * Organization admins get no unit role by being organization admins.
 */
// @rule R-SEC-013
// @rule R-ACC-004
export function requireRole(ctx: Ctx, path: string, role: Role): void {
  const adminRole = role === 'org_admin' || role === 'unit_admin';
  const deny = () => (adminRole && ctx.mfaRequired === true ? mfaRequired() : notAuthorized());
  if (role === 'org_admin') {
    const orgId = parseOrgPath(path);
    if (orgId !== ctx.orgId || !ctx.oa) throw orgId === ctx.orgId ? deny() : notAuthorized();
    return;
  }
  const ref = parseUnitPath(path);
  if (ref.orgId !== ctx.orgId) throw notAuthorized();
  if (!(ctx.units[ref.unitId] ?? []).includes(role)) throw deny();
}

/** The part of an event the host check needs: its full path and its host IDs. */
export interface EventLike {
  readonly path: string;
  readonly hostIds: readonly string[];
}

/** Host actions: org and unit match, the caller holds `host` there and is one of the event's hosts. */
// @rule R-ACC-007
// @rule R-ACC-008
export function requireHostOf(ctx: Ctx, event: EventLike): void {
  requireRole(ctx, event.path, 'host');
  if (!event.hostIds.includes(ctx.pid)) throw notAuthorized('This is not your event.');
}
