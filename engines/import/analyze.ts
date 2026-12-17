import { assignKeys, mergePairs } from './merge';
import { courseRows, lectureIssues } from './analyze-course';
import type { CourseContext } from './analyze-course';
import { columnLetter, requiredFields } from './columns';
import type { ColumnMap } from './columns';
import { fileIssue } from './issues-make';
import { MAX_ISSUES } from './limits';
import { ImportError } from './errors';
import type { Table } from './table';
import type { CourseRow, ImportKind, Issue } from './types';

export interface Analysis {
  readonly staged: CourseRow[];
  readonly issues: Issue[];
  readonly merged: number;
  readonly noFixedTime: number;
}

/** File-level issues: the header row, missing and ignored columns (R-IMP-003, R-IMP-004). */
// @rule R-IMP-003
// @rule R-IMP-004
export function columnIssues(kind: ImportKind, table: Table, columns: ColumnMap): Issue[] {
  const out: Issue[] = [];
  if (table.headerRow !== 1) out.push(fileIssue('HEADER_ROW_MOVED', 'info', []));
  for (const f of requiredFields(kind))
    if (!columns.byField.has(f))
      out.push(fileIssue('MISSING_REQUIRED_COLUMN', 'blocking', ['map_column'], f));
  const review: readonly [string, string][] = [
    ['classNbr', 'MISSING_CLASS_NBR'],
    ['section', 'MISSING_SECTION'],
  ];
  if (kind !== 'roster')
    for (const [field, code] of review)
      if (!columns.byField.has(field as never))
        out.push(fileIssue(code, 'review', ['map_column', 'accept']));
  table.headers.forEach((_, col) => {
    if (!columns.byCol.has(col))
      out.push(fileIssue('COLUMN_IGNORED', 'info', [], columnLetter(col)));
  });
  return out;
}

/** Schedule and enrollment files: rows, merged pairs, keys and every row-level issue. */
export function analyzeCourse(kind: ImportKind, table: Table, ctx: CourseContext): Analysis {
  const first = courseRows(table.rows, ctx);
  const paired = mergePairs(first.rows);
  const keyed = assignKeys(paired.rows);
  const skipped = new Set(keyed.rows.flatMap((r, at) => (r.merged && r.skipped ? [at] : [])));
  const own = first.issues.filter((i) => i.at === null || !skipped.has(i.at));
  const lectures = kind === 'schedule' ? lectureIssues(keyed.rows, ctx, own) : [];
  const issues = [...columnIssues(kind, table, ctx.columns), ...own, ...keyed.issues, ...lectures];
  if (issues.length > MAX_ISSUES)
    throw new ImportError('TOO_MANY_ISSUES', 'The file has too many problems to review.');
  const noFixedTime = keyed.rows.filter((r) => r.noFixedTime && !r.skipped).length;
  return { staged: keyed.rows, issues, merged: paired.merged, noFixedTime };
}
