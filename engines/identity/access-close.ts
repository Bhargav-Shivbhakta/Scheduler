import { accessState, parseWorkerAccess } from './access-window';
import { closeMembership } from './close-role';
import type { RoleCloseResult } from './close-role';
import { membershipPath, parseUnitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, MembershipDoc, Written } from './types';
import { requireId } from './validate';

/** The acting identity of the automatic close: no person, and the unit-admin role only inside this call. */
const SYSTEM = 'system';
/** A temporary worker has no term; the close event still names one (a stable placeholder ID). */
const NO_TERM = 'access';

export type ExpiredClose =
  | { readonly closed: true; readonly result: RoleCloseResult; readonly termId: string }
  | { readonly closed: false; readonly why: 'not_due' | 'not_open' };

/**
 * Closes ONE worker membership whose access ended (P-49 (4)). It re-reads the window inside the
 * transaction, so a membership that was extended (or re-imported with a later end) since the job
 * found it is skipped (R-ACC-035). The close goes through `closeMembership`, so the person's
 * tokens are revoked, `membership.changed` carries `previousRoles`, and `person.removed` follows
 * when this was their last open membership. Nothing is deleted (R-ACC-036).
 */
// @rule R-ACC-035
export async function closeExpiredWorker(
  unitPath: string,
  personId: unknown,
  deps: IdentityDeps,
): Promise<Written<ExpiredClose>> {
  const { orgId, unitId } = parseUnitPath(unitPath);
  const pid = requireId(personId, 'person');
  const current = await deps.tx.get<MembershipDoc>(membershipPath(orgId, unitId, pid));
  const none = (why: 'not_due' | 'not_open'): Written<ExpiredClose> => ({
    value: { closed: false, why },
    audit: [],
    events: [],
  });
  if (!current?.active || !current.roles.includes('worker')) return none('not_open');
  const access = parseWorkerAccess(current.workerAccess);
  if (accessState(access, deps.now().getTime()) !== 'ended') return none('not_due');
  const termId = access.termIds[access.termIds.length - 1] ?? NO_TERM;
  const ctx: Ctx = { orgId, pid: SYSTEM, oa: false, units: { [unitId]: ['unit_admin'] } };
  const out = await closeMembership(
    ctx,
    unitPath,
    pid,
    { role: 'worker', termId, reason: 'access_ended' },
    deps,
  );
  return { ...out, value: { closed: true, result: out.value, termId } };
}
