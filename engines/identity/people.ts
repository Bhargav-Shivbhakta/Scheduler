import { invalidInput } from './errors';
import { requireNotOwnerRole } from './trial-owner';
import { emailIndexPath, personPath, unitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { CleanRow } from './validate';
import type {
  WorkerAccess,
  DomainEvent,
  MembershipDoc,
  PersonDoc,
  UnitDoc,
  UnitRole,
} from './types';

export interface GrantSummary {
  readonly added: number;
  readonly changed: number;
  readonly unchanged: number;
}

export function makeEvent(
  deps: IdentityDeps,
  type: Exclude<DomainEvent['type'], 'membership.changed'>,
  payload: Record<string, unknown>,
): DomainEvent {
  return { id: deps.newId(), type, payload, at: deps.now().toISOString() };
}

export function newPerson(deps: IdentityDeps, row: CleanRow, actor: string): PersonDoc {
  const at = deps.now().toISOString();
  return {
    emailLower: row.emailLower,
    displayName: row.displayName,
    samlSubject: null,
    authUid: null,
    status: 'active',
    orgAdmin: false,
    tokensValidAfter: deps.now(),
    lastActiveAt: null,
    createdAt: at,
    updatedAt: at,
    updatedBy: actor,
  };
}

export async function requireActiveUnit(
  deps: IdentityDeps,
  orgId: string,
  unitId: string,
): Promise<void> {
  const unit = await deps.tx.get<UnitDoc>(unitPath(orgId, unitId));
  if (unit?.status !== 'active') throw invalidInput('That unit does not exist.');
}

/**
 * Finds the person through the email index or creates both in this transaction, so two
 * concurrent imports of the same email cannot make two people (the second one retries).
 * A removed person is brought back as active and never regains the organization-admin flag.
 */
export async function ensurePerson(
  deps: IdentityDeps,
  orgId: string,
  row: CleanRow,
  actor: string,
): Promise<{ pid: string; isNew: boolean }> {
  const indexPath = emailIndexPath(orgId, row.emailLower);
  const index = await deps.tx.get<{ pid: string }>(indexPath);
  if (!index) {
    const pid = deps.newId();
    deps.tx.set(personPath(orgId, pid), newPerson(deps, row, actor));
    deps.tx.set(indexPath, { pid, createdAt: deps.now().toISOString() });
    return { pid, isNew: true };
  }
  const found = await deps.tx.get<PersonDoc>(personPath(orgId, index.pid));
  if (found?.status === 'removed') {
    const at = deps.now().toISOString();
    const back = { ...found, status: 'active', orgAdmin: false, updatedAt: at, updatedBy: actor };
    deps.tx.set(personPath(orgId, index.pid), back);
  }
  return { pid: index.pid, isNew: false };
}

/**
 * Adds `role` to the person's membership in the unit; returns the membership's full role list
 * after the change, or null when nothing changed.
 */
export async function ensureRole(
  deps: IdentityDeps,
  path: string,
  who: { orgId: string; pid: string; emailLower?: string },
  role: UnitRole,
  actor: string,
): Promise<UnitRole[] | null> {
  const current = await deps.tx.get<MembershipDoc>(path);
  if (current?.active && current.roles.includes(role)) return null;
  await requireNotOwnerRole(deps, who.orgId, who.pid, role, who.emailLower);
  const at = deps.now().toISOString();
  const roles = [...new Set([...(current?.active ? current.roles : []), role])];
  deps.tx.set(path, {
    ...current,
    orgId: who.orgId,
    personId: who.pid,
    roles,
    active: true,
    createdAt: current?.createdAt ?? at,
    updatedAt: at,
    updatedBy: actor,
  });
  return roles;
}

/**
 * Grants the worker role with its access window in ONE membership write (a second write to the
 * same path in a transaction is refused). Returns the roles after, whether the role was added,
 * and whether anything changed at all (a later end date changes the window only).
 */
export async function ensureWorker(
  deps: IdentityDeps,
  path: string,
  who: { orgId: string; pid: string },
  window: (current: MembershipDoc | undefined) => WorkerAccess,
  actor: string,
  extra: Partial<Pick<MembershipDoc, 'defaultGradingMinutesPerWeek'>> = {},
): Promise<{ roles: UnitRole[]; roleAdded: boolean; changed: boolean }> {
  const current = await deps.tx.get<MembershipDoc>(path);
  const hadRole = current?.active === true && current.roles.includes('worker');
  const workerAccess = window(current);
  const same = hadRole && JSON.stringify(current.workerAccess) === JSON.stringify(workerAccess);
  const roles = [...new Set([...(current?.active ? current.roles : []), 'worker' as UnitRole])];
  if (same) return { roles, roleAdded: false, changed: false };
  const at = deps.now().toISOString();
  const { endReason: _gone, ...rest } = current ?? ({} as MembershipDoc);
  void _gone;
  deps.tx.set(path, {
    ...rest,
    orgId: who.orgId,
    personId: who.pid,
    ...extra,
    roles,
    active: true,
    workerAccess,
    version: (current?.version ?? 0) + 1,
    createdAt: current?.createdAt ?? at,
    updatedAt: at,
    updatedBy: actor,
  });
  return { roles, roleAdded: !hadRole, changed: true };
}
