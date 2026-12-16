import type { WeekLedger } from '../rules';
import { requireUnitIds, totalAllocated } from './allocation';
import { parsePersonPath, requireWeekKey } from './paths';
import type { HoursTx } from './ports';
import { readLedger } from './store';

/**
 * The input shape Rules `checkEligibility` expects: allocated minutes across ALL units plus the
 * work minutes for the week (R-HRS-010 side: one ledger per person, every unit). `unitIds` must
 * list every unit where the person holds an active membership; a unit with a stored allocation
 * is always counted, and a unit with none uses the membership default (R-HRS-011). A missing
 * ledger means an empty week. Nothing here depends on any personal attribute (R-HRS-036).
 */
// @rule R-HRS-036
export async function ledgerView(
  tx: HoursTx,
  personPath: string,
  weekKey: string,
  unitIds: readonly string[],
): Promise<WeekLedger> {
  const { orgId, pid } = parsePersonPath(personPath);
  const units = requireUnitIds(unitIds);
  const ledger = await readLedger(tx, orgId, pid, requireWeekKey(weekKey));
  return {
    allocatedMinutes: await totalAllocated(tx, orgId, pid, ledger, units),
    workMinutes: ledger.workMinutes,
  };
}
