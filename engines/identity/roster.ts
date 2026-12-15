import { requireRole } from './guards';
import { grantAudit, grantRole, type GrantSummary } from './people';
import { parseUnitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, Written } from './types';
import { cleanRows } from './validate';

async function importRows(
  ctx: Ctx,
  path: string,
  rows: unknown,
  role: 'worker' | 'host',
  action: string,
  deps: IdentityDeps,
): Promise<Written<GrantSummary>> {
  requireRole(ctx, path, 'unit_admin');
  const ref = parseUnitPath(path);
  const clean = cleanRows(rows);
  const { summary, events } = await grantRole(ctx, ref, clean, role, deps);
  return { value: summary, events, audit: grantAudit(deps, ctx, action, path, summary) };
}

/** Roster upload: creates people and grants the worker role; the only way to become a worker. */
// @rule R-ACC-006
export function upsertPeopleFromRoster(
  ctx: Ctx,
  unitPath: string,
  rows: unknown,
  deps: IdentityDeps,
): Promise<Written<GrantSummary>> {
  return importRows(ctx, unitPath, rows, 'worker', 'roster.upsert', deps);
}

/** Schedule import: creates people and grants the host role from the instructor field. */
// @rule R-ACC-005
export function deriveHostsFromSchedule(
  ctx: Ctx,
  unitPath: string,
  rows: unknown,
  deps: IdentityDeps,
): Promise<Written<GrantSummary>> {
  return importRows(ctx, unitPath, rows, 'host', 'schedule.deriveHosts', deps);
}
