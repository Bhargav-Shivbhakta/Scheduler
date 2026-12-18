import { IdentityError } from '@scheduler/engine-identity';
import type { Ctx, TermLimit, UnitRole } from '@scheduler/engine-identity';
import { parseUnitPath } from './access-queue';
import type { AccessRuntimes } from './access-handlers';

/**
 * Org, then unit, then role, before any read of org data (T-77). A caller from another org learns
 * nothing: no data, no count, only the same refusal as a missing role.
 */
export function requireUnitRole(ctx: Ctx, unitPath: string, role: UnitRole): void {
  const unit = parseUnitPath(unitPath);
  if (unit.orgId !== ctx.orgId || !(ctx.units[unit.unitId] ?? []).includes(role))
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
}

/** The term lookups the engine needs (P-68): terms are read here because the engine cannot list them. */
export function termLimit(rt: AccessRuntimes, orgId: string): TermLimit {
  return {
    termEndOn: (date) => rt.source.termEndContaining(orgId, date),
    termEndById: (termId) => rt.source.termEndsOn(orgId, termId),
  };
}
