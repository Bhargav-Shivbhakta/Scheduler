import { recordInvalid } from './errors';
import type { ReportScope } from './ports';
import { aggregateRead, checkReportInput } from './report-common';
import type { ReportPage } from './report-common';
import type { ReadResult } from './trail';
import type { UnitReportDeps } from './unit-reports';

export interface CourseRow {
  readonly offeringId: string;
  readonly subject: string;
  readonly catalog: string;
  readonly section: string;
}

/**
 * Offerings of a term that have no event and are not marked (by the pack's `skipField`) as needing none (R-EXM-023). Pages
 * by offering ID. Course names only; no person is read.
 */
// @rule R-EXM-023
export function offeringsWithoutEvents(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: Pick<UnitReportDeps, 'notice'> & { readonly skipField: string },
): Promise<ReadResult<ReportPage<CourseRow>>> {
  const input = checkReportInput(rawInput);
  return aggregateRead(rawCtx, input, scope, 'noEvents', async () => {
    if (input.termId === undefined) throw recordInvalid('term');
    const listed = await scope.tx.listPage<Record<string, unknown>>(`${input.unitPath}/offerings`, {
      where: { field: 'termId', equals: input.termId },
      limit: input.limit,
      ...(input.afterId === undefined ? {} : { afterId: input.afterId }),
    });
    const rows: CourseRow[] = [];
    for (const o of listed) {
      if (o.data[deps.skipField] === true) continue;
      const events = await scope.tx.listPage(`${input.unitPath}/events`, {
        where: { field: 'offeringId', equals: o.id },
        limit: 1,
      });
      const text = (k: string) => (typeof o.data[k] === 'string' ? (o.data[k] as string) : '');
      if (events.length === 0)
        rows.push({
          offeringId: o.id,
          subject: text('subject'),
          catalog: text('catalog'),
          section: text('section'),
        });
    }
    const last = listed[listed.length - 1];
    const next = listed.length === input.limit && last ? last.id : null;
    return { notice: deps.notice, rows, next };
  });
}
