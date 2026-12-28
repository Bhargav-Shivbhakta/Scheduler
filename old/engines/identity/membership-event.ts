import { invalidInput } from './errors';
import { isId, parseOrgPath } from './paths';
import type { IdentityDeps } from './ports';
import type { DomainEvent, UnitRole } from './types';

export interface MembershipChangedInput {
  readonly orgPath: string;
  readonly personId: string;
  readonly unitId: string;
  /** The roles the person holds in the unit after the change (empty when the membership closed). */
  readonly roles: readonly UnitRole[];
  /** The roles the person held in the unit before the change. Required: consumers key on it. */
  readonly previousRoles: readonly UnitRole[];
  readonly termId?: string;
  /** `access_ended` when the worker role closed because its access window ran out. */
  readonly reason?: 'access_ended';
}

const ROLES: readonly string[] = ['unit_admin', 'host', 'worker'];

function roleList(value: unknown, what: string): UnitRole[] {
  if (!Array.isArray(value) || !value.every((r) => typeof r === 'string' && ROLES.includes(r)))
    throw invalidInput(`The ${what} must be a list of roles.`);
  return [...new Set(value as UnitRole[])];
}

/**
 * The only way Identity writes a `membership.changed` event (T-62). `previousRoles` is required
 * by the type and checked here, so "worker role lost" (worker in `previousRoles`, not in `roles`)
 * can always be decided by a consumer. The payload matches the Audit event catalog.
 */
// @rule R-NOT-037
export function membershipChangedEvent(
  input: MembershipChangedInput,
  deps: Pick<IdentityDeps, 'newId' | 'now'>,
): DomainEvent {
  const orgId = parseOrgPath(input.orgPath);
  if (!isId(input.personId) || !isId(input.unitId))
    throw invalidInput('The person or unit is not valid.');
  const roles = roleList(input.roles, 'roles');
  const previousRoles = roleList(input.previousRoles, 'previous roles');
  const payload: Record<string, unknown> = {
    orgId,
    unitId: input.unitId,
    personId: input.personId,
    roles,
    previousRoles,
    active: roles.length > 0,
  };
  if (input.termId !== undefined) {
    if (!isId(input.termId)) throw invalidInput('The term is not valid.');
    payload['termId'] = input.termId;
  }
  if (input.reason !== undefined) {
    if (input.reason !== 'access_ended') throw invalidInput('The reason is not valid.');
    payload['reason'] = input.reason;
  }
  return { id: deps.newId(), type: 'membership.changed', payload, at: deps.now().toISOString() };
}
