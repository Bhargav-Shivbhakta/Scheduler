import { HoursError } from './errors';
import { membershipPathOf } from './paths';
import type { HoursTx } from './ports';
import type { LedgerDoc } from './types';

/**
 * A membership must carry the `orgId` and `personId` the Identity engine writes (T-32), equal to
 * the organization and person it is read for. One that does not could not be found by the
 * lookup, so it is refused (MEMBERSHIP_INVALID) instead of being silently left out (R-HRS-051).
 */
// @rule R-HRS-051
export function requireMembershipIds(raw: unknown, orgId: string, pid: string): void {
  const m = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (m['orgId'] !== orgId || m['personId'] !== pid)
    throw new HoursError(
      'MEMBERSHIP_INVALID',
      'The membership record has no organization or person.',
    );
}

/** The default of one membership document (see `defaultAllocation`). */
export function defaultOf(raw: unknown, orgId: string, pid: string): number {
  requireMembershipIds(raw, orgId, pid);
  const m = raw as Record<string, unknown>;
  if (!Array.isArray(m['roles']) || typeof m['active'] !== 'boolean')
    throw new HoursError('MEMBERSHIP_INVALID', 'The membership record is not valid.');
  if (!m['active'] || !m['roles'].includes('worker')) return 0;
  const value = m['defaultGradingMinutesPerWeek'];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new HoursError('MEMBERSHIP_INVALID', 'The default allocation is not set.');
  return value;
}

/**
 * The worker's own default grading minutes in one unit (R-HRS-011). A missing membership throws
 * NOT_A_MEMBER; an inactive membership or one without the worker role has no allocation (0). An
 * active worker membership without a valid `defaultGradingMinutesPerWeek` throws
 * MEMBERSHIP_INVALID: the default is never invented.
 */
export async function defaultAllocation(
  tx: HoursTx,
  orgId: string,
  unitId: string,
  pid: string,
): Promise<number> {
  const m = await tx.get<unknown>(membershipPathOf(orgId, unitId, pid));
  if (m === undefined) throw new HoursError('NOT_A_MEMBER', 'This person is not in the unit.');
  return defaultOf(m, orgId, pid);
}

/** Explicit allocation for the unit in this week's ledger, else the membership default. */
// @rule R-HRS-011
export async function allocationIn(
  tx: HoursTx,
  orgId: string,
  pid: string,
  unitId: string,
  ledger: LedgerDoc,
): Promise<number> {
  const set = Object.hasOwn(ledger.allocatedByUnit, unitId)
    ? ledger.allocatedByUnit[unitId]
    : undefined;
  return set ?? (await defaultAllocation(tx, orgId, unitId, pid));
}

/** The person must hold an active worker membership in the unit. */
export async function requireWorkerMember(
  tx: HoursTx,
  orgId: string,
  unitId: string,
  pid: string,
): Promise<void> {
  const m = await tx.get<{ roles?: unknown; active?: unknown }>(
    membershipPathOf(orgId, unitId, pid),
  );
  if (m !== undefined) requireMembershipIds(m, orgId, pid);
  const ok =
    m !== undefined && m.active === true && Array.isArray(m.roles) && m.roles.includes('worker');
  if (!ok) throw new HoursError('NOT_A_MEMBER', 'This person is not an active worker in the unit.');
}
