import { makeIssue } from './issues-make';
import type { CourseRow, Issue } from './types';

/**
 * Paired lab rows (one in-person row and one ONLINE row with the same enrollment) become one:
 * the ONLINE row is kept in the staging order but skipped, so students count once (R-IMP-006).
 */
// @rule R-IMP-006
export function mergePairs(rows: readonly CourseRow[]): { rows: CourseRow[]; merged: number } {
  const groups = new Map<string, number[]>();
  rows.forEach((r, at) => {
    const tuple = [r.subject, r.catalog, r.component, r.section, r.classNbr, r.enrollment ?? ''];
    const list = groups.get(tuple.join('|')) ?? [];
    list.push(at);
    groups.set(tuple.join('|'), list);
  });
  const out = [...rows];
  let merged = 0;
  for (const at of groups.values()) {
    const [a, b] = at.map((i) => rows[i] as CourseRow);
    if (at.length !== 2 || a === undefined || b === undefined || a.online === b.online) continue;
    const online = a.online ? at[0] : at[1];
    const kept = a.online ? at[1] : at[0];
    out[online as number] = {
      ...(rows[online as number] as CourseRow),
      skipped: true,
      merged: true,
    };
    out[kept as number] = { ...(rows[kept as number] as CourseRow), merged: true };
    merged++;
  }
  return { rows: out, merged };
}

/** Sets each row's natural key; a repeated Class Nbr is a blocking issue (R-IMP-018). */
// @rule R-IMP-018
export function assignKeys(rows: readonly CourseRow[]): { rows: CourseRow[]; issues: Issue[] } {
  const seen = new Map<string, number>();
  const issues: Issue[] = [];
  const out = rows.map((r, at) => {
    if (r.skipped) return { ...r, key: `m|${r.n}` };
    const base =
      r.classNbr !== ''
        ? `c|${r.classNbr}`
        : `s|${r.subject}|${r.catalog}|${r.component}|${r.section}`;
    const times = seen.get(base) ?? 0;
    seen.set(base, times + 1);
    if (times > 0 && r.classNbr !== '')
      issues.push(
        makeIssue({
          code: 'DUPLICATE_KEY',
          severity: 'blocking',
          row: r.n,
          at,
          column: null,
          fixes: ['skip_row'],
        }),
      );
    return { ...r, key: times === 0 ? base : `${base}|${times}` };
  });
  return { rows: out, issues };
}
