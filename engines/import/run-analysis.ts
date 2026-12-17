import { analyzeCourse } from './analyze';
import type { Analysis } from './analyze';
import { analyzeHosts } from './analyze-hosts';
import type { HostPair } from './analyze-hosts';
import { analyzeRoster } from './analyze-roster';
import { buildColumns } from './columns';
import { findRefusal } from './refuse';
import type { RefusalCategory } from './refuse';
import { parseTable } from './table';
import type { FacultyDirectory } from './ports';
import type { ImportKind, Issue, Mapping, Staged } from './types';
import { cleanId } from './values';

export type Outcome =
  | { readonly refused: RefusalCategory }
  | {
      readonly refused: null;
      readonly staged: readonly Staged[];
      readonly issues: Issue[];
      readonly rows: number;
      readonly merged: number;
      /** Only for a `hosts` file: kept in memory for the directory, never staged. */
      readonly hosts?: { readonly pairs: HostPair[]; readonly skipped: number };
    };

/**
 * Parses a file and checks it. Any banned header or value rejects the WHOLE file (T-41); only
 * the category is returned. Faculty IDs are matched in memory and dropped (I9-4).
 */
export async function analyzeBytes(
  kind: ImportKind,
  bytes: Uint8Array,
  mapping: Mapping,
  ctx: {
    readonly orgId: string;
    readonly domains: readonly string[];
    readonly directory: FacultyDirectory;
  },
): Promise<Outcome> {
  const table = parseTable(bytes);
  const columns = buildColumns(kind, table.headers, mapping);
  const refused = findRefusal(kind, table.headers, table.rows, columns.byCol);
  if (refused !== null) return { refused };
  if (kind === 'hosts') {
    const h = analyzeHosts(table, columns, ctx.domains);
    return { refused: null, staged: [], issues: [], rows: table.rows.length, merged: 0, hosts: h };
  }
  if (kind === 'roster') {
    const r = analyzeRoster(table, columns, ctx.domains);
    return { refused: null, staged: r.staged, issues: r.all, rows: table.rows.length, merged: 0 };
  }
  const col = columns.byField.get('facultyId');
  const ids =
    col === undefined
      ? []
      : [...new Set(table.rows.map((r) => cleanId(r.cells[col] ?? '')).filter((x) => x !== ''))];
  const facultyEmails =
    ids.length === 0 ? new Map<string, string>() : await ctx.directory.emailsFor(ctx.orgId, ids);
  const a: Analysis = analyzeCourse(kind, table, { columns, facultyEmails, domains: ctx.domains });
  return {
    refused: null,
    staged: a.staged,
    issues: a.issues,
    rows: table.rows.length,
    merged: a.merged,
  };
}
