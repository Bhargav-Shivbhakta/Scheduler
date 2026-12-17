import { requireRole } from './guards';
import { membershipChangedEvent } from './membership-event';
import { makeEvent } from './people';
import { membershipPath, orgPath, parseUnitPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, MembershipDoc, PersonDoc, Written } from './types';
import { requireId } from './validate';

export interface RemovalResult {
  /** True when the membership was active and is now closed. */
  readonly removed: boolean;
  /** True when the person has no active membership left and is now removed from the organization. */
  readonly personRemoved: boolean;
}

export async function closeWholeMembership(
  ctx: Ctx,
  ids: { orgId: string; unitId: string; pid: string },
  current: MembershipDoc,
  person: PersonDoc,
  deps: IdentityDeps,
): Promise<boolean> {
  const { orgId, unitId, pid } = ids;
  const at = deps.now().toISOString();
  deps.tx.set(membershipPath(orgId, unitId, pid), {
    ...current,
    orgId,
    personId: pid,
    active: false,
    updatedAt: at,
    updatedBy: ctx.pid,
  });
  const rest = await deps.tx.listMemberships(orgId, pid);
  const stillActive = rest.some((m) => m.unitId !== unitId && m.data.active);
  const personRemoved = !stillActive && !person.orgAdmin;
  const gone = personRemoved ? { status: 'removed' as const, orgAdmin: false } : {};
  const stamp = { tokensValidAfter: deps.now(), updatedAt: at, updatedBy: ctx.pid };
  deps.tx.set(personPath(orgId, pid), { ...person, ...gone, ...stamp });
  const uid = person.authUid;
  // Revoked only after the commit: a rolled-back removal must not sign anyone out (R-ACC-012).
  if (uid !== null) deps.afterCommit(() => deps.auth.revokeRefreshTokens(uid));
  return personRemoved;
}

function removalEntry(ctx: Ctx, path: string, before: MembershipDoc, at: string) {
  return {
    actorId: ctx.pid,
    action: 'roster.remove',
    target: path,
    before,
    after: { active: false },
    at,
  };
}

/**
 * Closes a person's membership in a unit. Tokens are invalidated at once (`tokensValidAfter`,
 * refresh tokens revoked) so no action succeeds after removal; the person is removed from the
 * organization when no active membership is left. Emits `membership.changed` (the Booking
 * consumer releases future claims from it) and, for a last membership, `person.removed`.
 */
// @rule R-ACC-011
// @rule R-ACC-012
export async function releaseOnRemoval(
  ctx: Ctx,
  unitPath: string,
  personId: unknown,
  deps: IdentityDeps,
): Promise<Written<RemovalResult>> {
  requireRole(ctx, unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const pid = requireId(personId, 'person');
  const path = membershipPath(orgId, unitId, pid);
  const current = await deps.tx.get<MembershipDoc>(path);
  const person = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
  if (!current?.active || !person) {
    return { value: { removed: false, personRemoved: false }, audit: [], events: [] };
  }
  const personRemoved = await closeWholeMembership(
    ctx,
    { orgId, unitId, pid },
    current,
    person,
    deps,
  );
  const payload = { orgId, unitId, personId: pid };
  const events = [
    membershipChangedEvent(
      { orgPath: orgPath(orgId), unitId, personId: pid, roles: [], previousRoles: current.roles },
      deps,
    ),
  ];
  if (personRemoved) events.push(makeEvent(deps, 'person.removed', payload));
  const audit = [removalEntry(ctx, path, current, deps.now().toISOString())];
  return { value: { removed: true, personRemoved }, audit, events };
}
