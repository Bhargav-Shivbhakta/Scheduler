import { invalidInput } from './errors';
import { requireRole } from './guards';
import { ensureRole, makeEvent, requireActiveUnit } from './people';
import { membershipPath, orgPath, parseUnitPath, personPath, unitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, PersonDoc, Written } from './types';
import { cleanName, requireId } from './validate';

export interface CreateUnitInput {
  readonly name: unknown;
}

/** Creates a unit (department) in the caller's organization; organization admins only. */
// @rule R-ACC-003
export async function createUnit(
  ctx: Ctx,
  input: CreateUnitInput,
  deps: IdentityDeps,
): Promise<Written<{ unitPath: string }>> {
  requireRole(ctx, orgPath(ctx.orgId), 'org_admin');
  const name = cleanName(input?.name);
  const at = deps.now().toISOString();
  const path = unitPath(ctx.orgId, deps.newId());
  deps.tx.set(path, { name, status: 'active', createdAt: at, updatedAt: at, updatedBy: ctx.pid });
  const audit = [
    { actorId: ctx.pid, action: 'unit.create', target: path, before: null, after: { name }, at },
  ];
  return { value: { unitPath: path }, audit, events: [] };
}

/** Gives a person the unit_admin role in a unit; organization admins only. Idempotent. */
// @rule R-ACC-003
export async function appointAdmin(
  ctx: Ctx,
  path: unknown,
  personId: unknown,
  deps: IdentityDeps,
): Promise<Written<{ membershipPath: string }>> {
  const ref = parseUnitPath(path);
  requireRole(ctx, orgPath(ref.orgId), 'org_admin');
  const pid = requireId(personId, 'person');
  await requireActiveUnit(deps, ref.orgId, ref.unitId);
  const person = await deps.tx.get<PersonDoc>(personPath(ref.orgId, pid));
  if (person?.status !== 'active') throw invalidInput('That person is not in this organization.');
  const target = membershipPath(ref.orgId, ref.unitId, pid);
  const roles = await ensureRole(deps, target, { orgId: ref.orgId, pid }, 'unit_admin', ctx.pid);
  const value = { membershipPath: target };
  if (roles === null) return { value, audit: [], events: [] };
  const at = deps.now().toISOString();
  const where = { orgId: ref.orgId, unitId: ref.unitId, personId: pid };
  const events = [
    makeEvent(deps, 'membership.changed', {
      ...where,
      role: 'unit_admin',
      roles,
      previousRoles: roles.filter((r) => r !== 'unit_admin'),
      active: true,
    }),
  ];
  const audit = [
    {
      actorId: ctx.pid,
      action: 'admin.appoint',
      target,
      before: null,
      after: { role: 'unit_admin' },
      at,
    },
  ];
  return { value, audit, events };
}
