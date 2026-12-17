import { invalidInput } from './errors';
import { requireNotOwnerRole } from './trial-owner';
import { membershipChangedEvent } from './membership-event';
import { emailIndexPath, membershipPath, orgPath, personPath, unitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { CleanRow } from './validate';
import type {
  AuditEntry,
  Ctx,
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
async function ensurePerson(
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
 * Grants `role` to every row's person in the unit. Idempotent on `emailLower`: a second run
 * with the same rows changes and emits nothing.
 */
export async function grantRole(
  ctx: Ctx,
  path: { orgId: string; unitId: string },
  rows: readonly CleanRow[],
  role: UnitRole,
  deps: IdentityDeps,
): Promise<{ summary: GrantSummary; events: DomainEvent[] }> {
  await requireActiveUnit(deps, path.orgId, path.unitId);
  const events: DomainEvent[] = [];
  let added = 0;
  let changed = 0;
  for (const row of rows) {
    const { pid, isNew } = await ensurePerson(deps, path.orgId, row, ctx.pid);
    const mPath = membershipPath(path.orgId, path.unitId, pid);
    const who = { orgId: path.orgId, pid, emailLower: row.emailLower };
    const roles = await ensureRole(deps, mPath, who, role, ctx.pid);
    const roleChanged = roles !== null;
    const where = { unitId: path.unitId, personId: pid };
    if (isNew) events.push(makeEvent(deps, 'person.added', { orgId: path.orgId, personId: pid }));
    if (roles !== null)
      events.push(
        membershipChangedEvent(
          {
            orgPath: orgPath(path.orgId),
            ...where,
            roles,
            previousRoles: roles.filter((r) => r !== role),
          },
          deps,
        ),
      );
    if (isNew) added++;
    else if (roleChanged) changed++;
  }
  return { summary: { added, changed, unchanged: rows.length - added - changed }, events };
}

export function grantAudit(
  deps: IdentityDeps,
  ctx: Ctx,
  action: string,
  target: string,
  summary: GrantSummary,
): AuditEntry[] {
  if (summary.added + summary.changed === 0) return [];
  return [
    {
      actorId: ctx.pid,
      action,
      target,
      before: null,
      after: summary,
      at: deps.now().toISOString(),
    },
  ];
}
