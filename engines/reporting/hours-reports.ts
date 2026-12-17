import { readUnitHours } from '../hours';
import type { Ctx } from '../identity';
import { toCsv } from './csv';
import type { Cell } from './csv';
import { checkCsvInput } from './csv-summary';
import type { CsvFile } from './csv-summary';
import { invalidInput } from './errors';
import { checkCtx, parseUnitPath, roleError } from './guard';
import { nameOf } from './names';
import type { ReportScope } from './ports';
import { checkReportInput } from './report-common';
import { refuse } from './trail';
import type { ReadResult } from './trail';
import { HOURS_REPORT_CATEGORIES } from './types';
import type { ReportCopy } from './types';
import { requireId, requireWeekKey } from './validate';

export interface HoursReportDeps {
  readonly copy: ReportCopy;
  /** The unit's display name, for the "in {unit} only" line. */
  readonly unitName: (scope: ReportScope, unitPath: string) => Promise<string>;
  readonly fileId: string;
}

export const HOURS_COLUMNS = ['Name', 'Allocated minutes', 'Scheduled work minutes'] as const;

async function rowsOf(
  scope: ReportScope,
  ctx: Ctx,
  ids: readonly string[],
  hours: Map<string, [number, number]>,
) {
  const rows: Cell[][] = [];
  for (const id of ids) {
    const [allocated, work] = hours.get(id) as [number, number];
    rows.push([await nameOf(scope, ctx.orgId, id), allocated, work]);
  }
  return rows;
}

/**
 * Each worker's allocation and work minutes in THIS unit for one ledger week, as a CSV file for a
 * unit admin only (R13-4). Same rules as the summary file (R-RPT-007): the handling confirmation,
 * the not-a-time-record notice in row 1, neutralised cells, a private link of at most 15 minutes,
 * deleted after 24 hours. Hours writes the disclosure (`review`, category `hours`) for everyone
 * it read in the unit-week. The caller stores the text AFTER commit.
 */
// @rule R-HRS-017
export async function hoursExport(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: HoursReportDeps,
): Promise<ReadResult<CsvFile>> {
  const ctx = checkCtx(rawCtx);
  const input = checkReportInput(checkCsvInput(rawInput));
  if (input.weekKey === undefined) throw invalidInput('This report needs a week.');
  const weekKey = requireWeekKey(input.weekKey);
  const fileId = requireId(deps.fileId, 'file');
  const denied = roleError(ctx, input.unitPath, 'unit_admin');
  if (denied)
    return refuse(
      scope,
      ctx,
      `${input.unitPath}/hours/${weekKey}`,
      HOURS_REPORT_CATEGORIES,
      denied,
    );
  const view = await readUnitHours(ctx, input.unitPath, weekKey, { ...scope, tx: scope.hoursTx });
  const byId = new Map(
    view.rows.map((r) => [r.personId, [r.allocatedMinutes, r.workMinutes] as [number, number]]),
  );
  const ids = [...byId.keys()].sort();
  const unit = await deps.unitName(scope, input.unitPath);
  const label = deps.copy.inUnitOnly.replaceAll('{unit}', unit);
  const body = await rowsOf(scope, ctx, ids, byId);
  const { orgId, unitId } = parseUnitPath(input.unitPath);
  return {
    ok: true,
    value: {
      fileName: `${deps.copy.filePrefix}-hours-${unitId}-${weekKey}.csv`,
      text: toCsv([[deps.copy.notice], [label], [...HOURS_COLUMNS], ...body]),
      objectName: `exports/${orgId}/${unitId}/${fileId}.csv`,
    },
  };
}
