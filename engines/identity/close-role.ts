import { invalidInput } from './errors';
import { requireRole } from './guards';
import { membershipChangedEvent } from './membership-event';
import { makeEvent } from './people';
import { membershipPath, orgPath, parseUnitPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import { closeWholeMembership } from './removal';
import type { RemovalResult } from './removal';
import type { Ctx, DomainEvent, MembershipDoc, PersonDoc, UnitRole, Written } from './types';
import { requireId } from './validate';

/** Roles an import may take away. An admin role is never closed this way. */
const CLOSABLE: readonly UnitRole[] = ['worker', 'host'];

export interface CloseScope {
  readonly role: UnitRole;
  /** The term whose roster or schedule the change comes from; recorded in the audit entry and event. */
  readonly termId: string;
  /** `access_ended` when the worker's access window ran out (not a roster removal). */
  readonly reason?: 'access_ended';
}

export interface RoleCloseResult extends RemovalResult {
  /** Roles the person still holds in the unit afterwards. */
  readonly rolesLeft: readonly UnitRole[];
}

function scopeOf(raw: CloseScope): CloseScope {
  if (!CLOSABLE.includes(raw?.role)) throw invalidInput('That role cannot be closed this way.');
  if (raw.reason !== undefined && raw.reason !== 'access_ended')
    throw invalidInput('That close reason is not known.');
  const reason = raw.reason === undefined ? {} : { reason: raw.reason };
  return { role: raw.role, termId: requireId(raw.termId, 'term'), ...reason };
}

/**
 * Takes ONE role away from a person in a unit, for one term's change. The membership stays open
 * (and so does every other role) unless that was the last role; then it closes like
 * `releaseOnRemoval`. Tokens are invalidated either way so claims never show a role that is gone,
 * and `membership.changed` carries the roles left so Booking releases worker slots only when
 * `worker` is gone. Admin roles can never be closed here.
 */
interface Kept {
  readonly current: MembershipDoc;
  readonly person: PersonDoc;
  readonly rolesLeft: readonly UnitRole[];
  readonly where: Record<string, string>;
  readonly path: string;
}

/** `membership.changed` through Identity's typed builder: roles after, roles before, and the term. */
function changed(
  where: Record<string, string>,
  roles: readonly UnitRole[],
  previousRoles: readonly UnitRole[],
  deps: IdentityDeps,
  reason?: 'access_ended',
): DomainEvent {
  const { orgId, unitId, personId, termId } = where as Record<string, string>;
  return membershipChangedEvent(
    {
      orgPath: orgPath(orgId as string),
      unitId: unitId as string,
      personId: personId as string,
      roles,
      previousRoles,
      ...(termId === undefined ? {} : { termId }),
      ...(reason === undefined ? {} : { reason }),
    },
    deps,
  );
}

/** The last role is gone: the membership closes like a removal, and so does the person if it was their last unit. */
async function closeLast(
  ctx: Ctx,
  p: {
    current: MembershipDoc;
    person: PersonDoc;
    where: Record<string, string>;
    reason?: 'access_ended';
  },
  deps: IdentityDeps,
) {
  const { orgId, unitId, personId } = p.where as {
    orgId: string;
    unitId: string;
    personId: string;
  };
  const ids = { orgId, unitId, pid: personId };
  const marked = p.reason === undefined ? p.current : { ...p.current, endReason: p.reason };
  const personRemoved = await closeWholeMembership(ctx, ids, marked, p.person, deps);
  const events = [changed(p.where, [], p.current.roles, deps, p.reason)];
  if (personRemoved) events.push(makeEvent(deps, 'person.removed', { orgId, unitId, personId }));
  return { personRemoved, events };
}

/** The role is gone but others remain: rewrite the roles and end old sessions. */
function keepOpen(
  ctx: Ctx,
  p: Kept,
  deps: IdentityDeps,
  at: string,
  reason?: 'access_ended',
): DomainEvent[] {
  const { current, person, rolesLeft, where, path } = p;
  const marker = reason === undefined ? {} : { endReason: reason };
  deps.tx.set(path, {
    ...current,
    ...marker,
    roles: rolesLeft,
    updatedAt: at,
    updatedBy: ctx.pid,
  });
  deps.tx.set(personPath(where['orgId'] as string, where['personId'] as string), {
    ...person,
    tokensValidAfter: deps.now(),
    updatedAt: at,
    updatedBy: ctx.pid,
  });
  const uid = person.authUid;
  if (uid !== null) deps.afterCommit(() => deps.auth.revokeRefreshTokens(uid));
  return [changed(where, rolesLeft, current.roles, deps, reason)];
}

export async function closeMembership(
  ctx: Ctx,
  unitPath: string,
  personId: unknown,
  scope: CloseScope,
  deps: IdentityDeps,
): Promise<Written<RoleCloseResult>> {
  requireRole(ctx, unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const pid = requireId(personId, 'person');
  const { role, termId, reason } = scopeOf(scope);
  const path = membershipPath(orgId, unitId, pid);
  const current = await deps.tx.get<MembershipDoc>(path);
  const person = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
  const nothing = { removed: false, personRemoved: false, rolesLeft: current?.roles ?? [] };
  if (!current?.active || !person || !current.roles.includes(role))
    return { value: nothing, audit: [], events: [] };
  const rolesLeft = current.roles.filter((r) => r !== role);
  const at = deps.now().toISOString();
  const where = { orgId, unitId, personId: pid, termId };
  const audit = {
    actorId: ctx.pid,
    action: reason === 'access_ended' ? 'access.ended' : 'roster.removeRole',
    target: path,
    before: { roles: current.roles },
    after: { roles: rolesLeft, termId },
    at,
  };
  if (rolesLeft.length === 0) {
    const last = await closeLast(ctx, { current, person, where, reason }, deps);
    return {
      value: { removed: true, personRemoved: last.personRemoved, rolesLeft },
      audit: [audit],
      events: last.events,
    };
  }
  const kept = { current, person, rolesLeft, where, path };
  const events = keepOpen(ctx, kept, deps, at, reason);
  return { value: { removed: true, personRemoved: false, rolesLeft }, audit: [audit], events };
}
