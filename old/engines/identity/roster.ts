import { requireRole } from './guards';
import { rosterAccess, termAccessEnd } from './access-term';
import { grantAudit, grantRole } from './grant';
import { requireActiveUnit, type GrantSummary } from './people';
import { parseUnitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, MembershipDoc, Written } from './types';
import { cleanRows, requireId } from './validate';

async function importRows(
  ctx: Ctx,
  path: string,
  rows: unknown,
  role: 'worker' | 'host',
  action: string,
  deps: IdentityDeps,
  termId?: unknown,
): Promise<Written<GrantSummary>> {
  requireRole(ctx, path, 'unit_admin');
  const ref = parseUnitPath(path);
  const clean = cleanRows(rows);
  const worker = role === 'worker' ? await workerGrant(ref, termId, deps) : undefined;
  const { summary, events } = await grantRole(ctx, ref, clean, role, deps, worker);
  return { value: summary, events, audit: grantAudit(deps, ctx, action, path, summary) };
}

/** The access window of this term's roster: refused with ACCESS_END_UNSET until the unit sets the end. */
async function workerGrant(
  ref: { orgId: string; unitId: string },
  termId: unknown,
  deps: IdentityDeps,
) {
  await requireActiveUnit(deps, ref.orgId, ref.unitId);
  const term = requireId(termId, 'term');
  const endsAt = await termAccessEnd(deps, ref.orgId, ref.unitId, term);
  const nowIso = deps.now().toISOString();
  return {
    window: (current: MembershipDoc | undefined) =>
      rosterAccess(current, { termId: term, endsAt }, nowIso),
  };
}

/**
 * Roster upload: creates people and grants the worker role with the term's access end; the only
 * way to become a term worker. The term's end must be set first (R-ACC-031).
 */
// @rule R-ACC-006
// @rule R-ACC-031
export function upsertPeopleFromRoster(
  ctx: Ctx,
  unitPath: string,
  rows: unknown,
  termId: unknown,
  deps: IdentityDeps,
): Promise<Written<GrantSummary>> {
  return importRows(ctx, unitPath, rows, 'worker', 'roster.upsert', deps, termId);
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
