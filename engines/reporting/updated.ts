import { partReadyAt, summaryPeriods } from './periods';
import { loadReportingEnv } from './policy';
import type { ReadyRuntime } from './ready';
import { allowReportField } from './trail';
import { emit } from '../audit';
import { localClock } from './clock';
import { parseUnitPath } from './guard';
import { nowMs } from './validate';

/**
 * A closed part's record changed (a correction, or a host confirmation after the notice went
 * out): emits ONE content-free `report.weeklySummaryUpdated` per unit, part and local day, so a
 * burst of corrections sends one notice (R13-6 c). Nothing is sent while the summary was not
 * ready yet, because nobody could have seen the old rows. Returns what it did.
 */
// @rule R-RPT-015
export async function noteSummaryUpdated(
  runtime: ReadyRuntime,
  unitPath: string,
  shiftStartsAt: number,
  now: () => Date,
): Promise<'emitted' | 'skipped' | 'not-ready'> {
  const { orgId, unitId } = parseUnitPath(unitPath);
  const at = nowMs(now);
  const env = await runtime.snapshot((r) => loadReportingEnv(r, orgId));
  const part = summaryPeriods(env, { fromMs: shiftStartsAt, toMs: shiftStartsAt + 1 })[0];
  if (part === undefined || partReadyAt(part, { ...env, ...env.reporting }) > at)
    return 'not-ready';
  const day = localClock(at, env.timeZone).date.replaceAll('-', '');
  const id = `ru_${part.weekKey}_${part.monthKey}_${day}_${unitId}`;
  const payload = { unitPath, periodPart: { weekKey: part.weekKey, monthKey: part.monthKey } };
  try {
    await runtime.transact((s) =>
      emit(
        s.auditTx,
        orgId,
        { type: 'report.weeklySummaryUpdated', payload },
        { ...s, allowField: allowReportField },
        id,
      ),
    );
    return 'emitted';
  } catch (error) {
    if ((error as { code?: string }).code !== 'ALREADY_EXISTS') throw error;
    return 'skipped';
  }
}
