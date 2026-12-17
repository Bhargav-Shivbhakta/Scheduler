import { requireRole } from '../identity';
import type { Ctx, UnitRole } from '../identity';
import { invalidInput } from './errors';
import { asRecord, isId } from './validate';

/** The caller's context, checked for shape; anything else is INVALID_INPUT (fail closed). */
export function checkCtx(raw: unknown): Ctx {
  const c = asRecord(raw);
  if (c === undefined || !isId(c['orgId']) || !isId(c['pid']) || asRecord(c['units']) === undefined)
    throw invalidInput('The caller context is not valid.');
  return raw as Ctx;
}

/** The path's organization and unit must be the caller's, and the caller must hold the role. */
// @rule R-CLM-033
export function requireUnitRole(ctx: Ctx, unitPath: string, role: UnitRole): void {
  requireRole(ctx, unitPath, role);
}
