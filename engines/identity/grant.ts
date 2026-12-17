import { invalidInput } from './errors';
import { membershipChangedEvent } from './membership-event';
import { membershipPath, orgPath } from './paths';
import { ensurePerson, ensureRole, ensureWorker, makeEvent, requireActiveUnit } from './people';
import type { GrantSummary } from './people';
import type { IdentityDeps } from './ports';
import type { CleanRow } from './validate';
import type { AuditEntry, Ctx, DomainEvent, MembershipDoc, UnitRole, WorkerAccess } from './types';

export interface WorkerGrant {
  /** Computes the window for each person from their current membership (roster commit). */
  readonly window: (current: MembershipDoc | undefined) => WorkerAccess;
}

/** One row of a grant: the person, the role, and the events it causes. */
async function grantOne(
  ctx: Ctx,
  path: { orgId: string; unitId: string },
  row: CleanRow,
  role: UnitRole,
  deps: IdentityDeps,
  worker?: WorkerGrant,
): Promise<{ events: DomainEvent[]; isNew: boolean; roleChanged: boolean }> {
  const { pid, isNew } = await ensurePerson(deps, path.orgId, row, ctx.pid);
  const mPath = membershipPath(path.orgId, path.unitId, pid);
  const who = { orgId: path.orgId, pid, emailLower: row.emailLower };
  const done =
    worker === undefined
      ? await ensureRole(deps, mPath, who, role, ctx.pid)
      : await ensureWorker(deps, mPath, who, worker.window, ctx.pid);
  const roles = Array.isArray(done) || done === null ? done : done.roleAdded ? done.roles : null;
  const touched = done !== null && !Array.isArray(done) && done.changed;
  const events: DomainEvent[] = [];
  if (isNew) events.push(makeEvent(deps, 'person.added', { orgId: path.orgId, personId: pid }));
  if (roles !== null) {
    const where = { orgPath: orgPath(path.orgId), unitId: path.unitId, personId: pid };
    const previousRoles = roles.filter((r) => r !== role);
    events.push(membershipChangedEvent({ ...where, roles, previousRoles }, deps));
  }
  return { events, isNew, roleChanged: roles !== null || touched };
}

/**
 * Grants `role` to every row's person in the unit. Idempotent on `emailLower`: a second run
 * with the same rows changes and emits nothing. A worker grant carries the access window.
 */
export async function grantRole(
  ctx: Ctx,
  path: { orgId: string; unitId: string },
  rows: readonly CleanRow[],
  role: UnitRole,
  deps: IdentityDeps,
  worker?: WorkerGrant,
): Promise<{ summary: GrantSummary; events: DomainEvent[] }> {
  if ((role === 'worker') !== (worker !== undefined))
    throw invalidInput('A worker grant needs an access window.');
  await requireActiveUnit(deps, path.orgId, path.unitId);
  const events: DomainEvent[] = [];
  let added = 0;
  let changed = 0;
  for (const row of rows) {
    const one = await grantOne(ctx, path, row, role, deps, worker);
    events.push(...one.events);
    if (one.isNew) added++;
    else if (one.roleChanged) changed++;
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
