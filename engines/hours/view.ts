import type { WeekLedger } from '../rules';
import { effectiveAllocations, sumOf } from './effective';
import { parsePersonPath, requireWeekKey } from './paths';
import type { HoursTx } from './ports';
import { readLedger } from './store';

/**
 * The input shape Rules `checkEligibility` expects. Allocated minutes are the sum over every
 * active unit membership of the person: the week's stored allocation, else that membership's
 * default; a missing default fails closed (R-HRS-046). The memberships are loaded here, never
 * supplied by the caller. A missing ledger means an empty week. No personal attribute is read.
 */
// @rule R-HRS-036, R-HRS-045, R-HRS-046
export async function ledgerView(
  tx: HoursTx,
  personPath: string,
  weekKey: string,
): Promise<WeekLedger> {
  const { orgId, pid } = parsePersonPath(personPath);
  const ledger = await readLedger(tx, orgId, pid, requireWeekKey(weekKey));
  return {
    allocatedMinutes: sumOf(await effectiveAllocations(tx, orgId, pid, ledger)),
    workMinutes: ledger.workMinutes,
  };
}
