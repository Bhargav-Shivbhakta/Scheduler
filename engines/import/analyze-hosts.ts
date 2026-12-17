import { buildColumns } from './columns';
import { checkEmail } from './email';
import { ImportError } from './errors';
import { findRefusal } from './refuse';
import type { RefusalCategory } from './refuse';
import { parseTable } from './table';
import { cleanId } from './values';

export type HostsOutcome =
  | { readonly refused: RefusalCategory }
  | {
      readonly refused: null;
      /** Faculty ID to university email. Lives for this one request only (T-54 (1)). */
      readonly emails: ReadonlyMap<string, string>;
      readonly skipped: number;
    };

/**
 * Reads the faculty file that comes with a schedule: ID (as text, leading zeros kept) and
 * university email per row. A banned column refuses it like any other file. A row with no ID or
 * an email outside the organization is skipped and counted. The map is returned to the caller
 * and is never stored, hashed, cached or logged (R-IMP-010, R-IMP-011).
 */
// @rule R-IMP-010
export function readHostsFile(bytes: Uint8Array, domains: readonly string[]): HostsOutcome {
  const table = parseTable(bytes);
  const columns = buildColumns('hosts', table.headers, {});
  const refused = findRefusal('hosts', table.headers, table.rows, columns.byCol);
  if (refused !== null) return { refused };
  const idCol = columns.byField.get('facultyId');
  const mailCol = columns.byField.get('email');
  if (idCol === undefined || mailCol === undefined)
    throw new ImportError('BAD_FILE', 'The file needs a faculty ID column and an email column.');
  const emails = new Map<string, string>();
  let skipped = 0;
  for (const r of table.rows) {
    const id = cleanId(r.cells[idCol] ?? '');
    const mail = checkEmail(r.cells[mailCol] ?? '', domains);
    if (id === '' || mail.result !== 'ok') skipped++;
    else emails.set(id, mail.email);
  }
  return { refused: null, emails, skipped };
}
