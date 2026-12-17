import { addDays, localDateKey } from '../rules';
import { emit } from '../audit';
import type { AuditTx } from '../audit';
import { partReadyAt, summaryPeriods } from './periods';
import { loadReportingEnv } from './policy';
import type { ReportingEnv } from './policy';
import { allowReportField } from './trail';
import type { PeriodPart } from './types';
import { nowMs } from './validate';

export const READY_SCHEDULE = 'every 60 minutes';
/** A part whose notice was missed (an outage) is still sent for this long after it was due. */
export const READY_LOOKBACK_MS = 14 * 86_400_000;
const MS_DAY = 86_400_000;
const PAGE_LIMIT = 50;

/** What the job needs to find work: active organizations and units, and whether a unit had events. */
export interface ReadySource {
  orgIds(after: string | undefined): Promise<{ ids: readonly string[]; next?: string }>;
  unitIds(
    orgId: string,
    after: string | undefined,
  ): Promise<{ ids: readonly string[]; next?: string }>;
  /** How many events of the unit start in `[fromMs, toMs)`; no personal data is read. */
  eventCount(unitPath: string, fromMs: number, toMs: number): Promise<number>;
}

export interface ReadyRuntime {
  transact<T>(
    fn: (scope: { auditTx: AuditTx; now: () => Date; newId: () => string }) => Promise<T>,
  ): Promise<T>;
  snapshot<T>(
    fn: (reader: { get<D>(path: string): Promise<D | undefined> }) => Promise<T>,
  ): Promise<T>;
}

export interface ReadyResult {
  readonly emitted: number;
  readonly skipped: number;
  readonly failed: number;
}

type Counts = { emitted: number; skipped: number; failed: number };

/** Writes one event under a fixed ID: a repeat finds it and does nothing (once per unit and part). */
async function emitOnce(
  runtime: ReadyRuntime,
  orgId: string,
  id: string,
  type: string,
  payload: Record<string, unknown>,
): Promise<'emitted' | 'skipped'> {
  try {
    await runtime.transact((s) =>
      emit(s.auditTx, orgId, { type, payload }, { ...s, allowField: allowReportField }, id),
    );
    return 'emitted';
  } catch (error) {
    if ((error as { code?: string }).code === 'ALREADY_EXISTS') return 'skipped';
    throw error;
  }
}

export const readyEventId = (unitId: string, p: Pick<PeriodPart, 'weekKey' | 'monthKey'>): string =>
  `rr_${p.weekKey}_${p.monthKey}_${unitId}`;

/** Parts due now: ready at or before `now`, and not older than the look-back. */
export function duePartsAt(env: ReportingEnv, now: number): PeriodPart[] {
  const parts = summaryPeriods(env, { fromMs: now - READY_LOOKBACK_MS - 8 * MS_DAY, toMs: now });
  return parts.filter((p) => {
    const at = partReadyAt(p, { ...env, ...env.reporting });
    return at <= now && at > now - READY_LOOKBACK_MS;
  });
}

async function readyForUnit(
  source: ReadySource,
  runtime: ReadyRuntime,
  org: { orgId: string; unitId: string },
  parts: readonly PeriodPart[],
  out: Counts,
): Promise<void> {
  const unitPath = `orgs/${org.orgId}/units/${org.unitId}`;
  for (const p of parts) {
    try {
      const n = await source.eventCount(unitPath, Date.parse(p.startsAt), Date.parse(p.endsAt));
      if (n < 1) continue;
      const payload = { unitPath, periodPart: { weekKey: p.weekKey, monthKey: p.monthKey } };
      const r = await emitOnce(
        runtime,
        org.orgId,
        readyEventId(org.unitId, p),
        'report.weeklySummaryReady',
        payload,
      );
      out[r] += 1;
    } catch {
      out.failed += 1;
    }
  }
}

/**
 * Month-end reminder (P-51), only for an organization that turned it on: two days before the last
 * day of the month, once per month. It names the month and the deadline day and carries no hours.
 */
// @rule R-RPT-017
export async function monthEndReminder(
  runtime: ReadyRuntime,
  orgId: string,
  env: ReportingEnv,
  now: number,
): Promise<'emitted' | 'skipped' | 'off'> {
  if (!env.reporting.monthEndReminder) return 'off';
  const today = localDateKey(now, env.timeZone);
  const month = today.slice(0, 7);
  if (addDays(today, 3).slice(0, 7) === month) return 'off';
  if (addDays(today, 2).slice(0, 7) !== month) return 'off';
  const next = addDays(`${month}-28`, 5).slice(0, 7);
  const day = String(env.reporting.timesheetDeadlineDay).padStart(2, '0');
  const payload = { monthKey: month, deadlineDate: `${next}-${day}` };
  return emitOnce(runtime, orgId, `rm_${month}`, 'report.monthEndReminder', payload);
}

/**
 * The scheduled job: for each active organization and unit, emits `report.weeklySummaryReady`
 * once per unit and part when the part is ready (its close plus 24 hours, never later than the
 * deadline day for a month-end part). Only IDs travel: no hours, names or counts (R-RPT-006). A
 * failure on one organization, unit or part is counted and never stops the rest.
 */
// @rule R-RPT-006
// @rule R-RPT-015
export async function runReadyJob(
  source: ReadySource,
  runtime: ReadyRuntime,
  now: () => Date,
): Promise<ReadyResult> {
  const at = nowMs(now);
  const out: Counts = { emitted: 0, skipped: 0, failed: 0 };
  let orgAfter: string | undefined;
  for (let i = 0; i < PAGE_LIMIT; i += 1) {
    const page = await source.orgIds(orgAfter);
    for (const orgId of page.ids) await readyForOrg(source, runtime, orgId, at, out);
    if (page.next === undefined) break;
    orgAfter = page.next;
  }
  return out;
}

async function readyForOrg(
  source: ReadySource,
  runtime: ReadyRuntime,
  orgId: string,
  at: number,
  out: Counts,
) {
  try {
    const env = await runtime.snapshot((r) => loadReportingEnv(r, orgId));
    const parts = duePartsAt(env, at);
    if ((await monthEndReminder(runtime, orgId, env, at)) === 'emitted') out.emitted += 1;
    let after: string | undefined;
    for (let i = 0; i < PAGE_LIMIT; i += 1) {
      const page = await source.unitIds(orgId, after);
      for (const unitId of page.ids)
        await readyForUnit(source, runtime, { orgId, unitId }, parts, out);
      if (page.next === undefined) break;
      after = page.next;
    }
  } catch {
    out.failed += 1;
  }
}
