import { record } from '../audit';
import { requireRole } from '../identity';
import type { Ctx } from '../identity';
import { invalidInput, notAuthorized } from './errors';
import type { HealthScope } from './ports';
import { allowHealthField } from './trail';
import { asRecord, isId, parseUnitPath, requireInt } from './validate';

/** The request: exactly `unitPath` and `page` (1 to 20); anything else is INVALID_INPUT. */
export function checkInput(raw: unknown): { unitPath: string; page: number } {
  const r = asRecord(raw);
  const extra =
    r === undefined ? ['x'] : Object.keys(r).filter((k) => k !== 'unitPath' && k !== 'page');
  if (r === undefined || extra.length > 0) throw invalidInput('The request is not valid.');
  parseUnitPath(r['unitPath']);
  return { unitPath: r['unitPath'] as string, page: requireInt(r['page'], 'page', 1, 20) };
}

export function checkCtx(raw: unknown): Ctx {
  const c = asRecord(raw);
  if (c === undefined || !isId(c['orgId']) || !isId(c['pid']) || asRecord(c['units']) === undefined)
    throw invalidInput('The caller context is not valid.');
  return raw as Ctx;
}

/** A refused read is returned, not thrown, so its audit entry commits (checklist 16). */
export async function refuse(scope: HealthScope, ctx: Ctx, unitPath: string, error: Error) {
  const own = unitPath.startsWith(`orgs/${ctx.orgId}/`);
  const entry = {
    actorId: ctx.pid,
    action: 'read.denied',
    target: own ? unitPath : `orgs/${ctx.orgId}`,
    categories: ['attendance', 'hours'],
  };
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  await record(scope.tx, ctx.orgId, entry, deps);
  return { ok: false, error } as const;
}

/** Only a `unit_admin` of this unit; a records-only session is refused first (R-ACC-038). */
export function guard(ctx: Ctx, unitPath: string): Error | undefined {
  if (ctx.recordsOnly === true) return notAuthorized();
  try {
    requireRole(ctx, unitPath, 'unit_admin');
    return undefined;
  } catch (error) {
    return error as Error;
  }
}
