import { readUnitHours } from '../hours';
import type { UnitHoursRow } from '../hours';
import type { Ctx } from '../identity';
import { invalidInput, recordInvalid } from './errors';
import { checkCtx, roleError } from './guard';
import type { ReportScope } from './ports';
import type { ReportPage } from './report-common';
import { checkReportInput } from './report-common';
import { refuse } from './trail';
import type { ReadResult } from './trail';
import { HOURS_REPORT_CATEGORIES } from './types';
import { requireWeekKey } from './validate';

export interface HoursRow {
  readonly personId: string;
  readonly displayName: string;
  /** This unit's allocation and work only. */
  readonly allocatedMinutes: number;
  readonly workMinutes: number;
}

export interface HoursReportDeps {
  readonly notice: string;
  /** `in {unit} only`, already filled in for this unit by the caller's copy. */
  readonly unitName: (scope: ReportScope, unitPath: string) => Promise<string>;
  readonly inUnitOnly: string;
}

export interface HoursReport extends ReportPage<HoursRow> {
  readonly weekKey: string;
  readonly totalsLabel: string;
}

async function nameOf(scope: ReportScope, orgId: string, id: string): Promise<string> {
  const p = await scope.tx.get<{ displayName?: unknown }>(`orgs/${orgId}/people/${id}`);
  if (typeof p?.displayName !== 'string') throw recordInvalid('person');
  return p.displayName;
}

async function pageOf(
  ctx: Ctx,
  rows: readonly UnitHoursRow[],
  p: { afterId?: string | undefined; limit: number },
  scope: ReportScope,
) {
  const sorted = [...rows].sort((a, b) => a.personId.localeCompare(b.personId));
  const afterId = p.afterId;
  const after = afterId === undefined ? sorted : sorted.filter((r) => r.personId > afterId);
  const mine = after.slice(0, p.limit);
  const out: HoursRow[] = [];
  for (const r of mine) {
    out.push({
      personId: r.personId,
      displayName: await nameOf(scope, ctx.orgId, r.personId),
      allocatedMinutes: r.allocatedMinutes,
      workMinutes: r.workMinutes,
    });
  }
  const last = mine[mine.length - 1];
  return { rows: out, next: after.length > p.limit && last ? last.personId : null };
}

async function hoursRead(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: HoursReportDeps,
  only: (r: UnitHoursRow) => boolean,
): Promise<ReadResult<HoursReport>> {
  const ctx = checkCtx(rawCtx);
  const input = checkReportInput(rawInput);
  if (input.weekKey === undefined) throw invalidInput('This report needs a week.');
  const weekKey = requireWeekKey(input.weekKey);
  const denied = roleError(ctx, input.unitPath, 'unit_admin');
  if (denied)
    return refuse(
      scope,
      ctx,
      `${input.unitPath}/hours/${weekKey}`,
      HOURS_REPORT_CATEGORIES,
      denied,
    );
  const hours = await readUnitHours(ctx, input.unitPath, weekKey, { ...scope, tx: scope.hoursTx });
  const page = await pageOf(ctx, hours.rows.filter(only), input, scope);
  const unit = await deps.unitName(scope, input.unitPath);
  const totalsLabel = deps.inUnitOnly.replaceAll('{unit}', unit);
  return { ok: true, value: { notice: deps.notice, weekKey, totalsLabel, ...page } };
}

/**
 * Each worker's allocation and work minutes in THIS unit for one ledger week, a unit admin only
 * (R13-4). Hours writes the disclosure (`review`, category `hours`) for everyone it read in the
 * unit-week; the page returns the rows after `afterId`, at most `limit` (R-RPT-013).
 */
// @rule R-HRS-017
export function hoursExport(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: HoursReportDeps,
): Promise<ReadResult<HoursReport>> {
  return hoursRead(rawCtx, rawInput, scope, deps, () => true);
}

/**
 * The for-information list of workers whose allocated plus claimed hours go over the soft limit
 * when every unit is counted. It shows this unit's minutes only and never another unit's
 * numbers (R13-8); nobody is blocked by it (R-HRS-035).
 */
// @rule R-HRS-035
export function overCapList(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: HoursReportDeps,
): Promise<ReadResult<HoursReport>> {
  return hoursRead(rawCtx, rawInput, scope, deps, (r) => r.overSoftLimitAcrossUnits);
}
