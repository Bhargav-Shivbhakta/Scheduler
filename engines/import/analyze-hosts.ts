import type { ColumnMap } from './columns';
import { checkEmail } from './email';
import { ImportError } from './errors';
import type { Table } from './table';
import { cleanId } from './values';

export interface HostPair {
  readonly facultyId: string;
  readonly email: string;
}

export interface HostsAnalysis {
  readonly pairs: HostPair[];
  readonly skipped: number;
}

/**
 * Reads a faculty file: ID (as text) and university email per row. A row with no ID, or an email
 * that is not on the organization, is skipped and counted; nothing about it is kept. The pairs go
 * to the directory in memory and nowhere else (R-IMP-010, R-IMP-011).
 */
// @rule R-IMP-010
export function analyzeHosts(
  table: Table,
  columns: ColumnMap,
  domains: readonly string[],
): HostsAnalysis {
  const idCol = columns.byField.get('facultyId');
  const mailCol = columns.byField.get('email');
  if (idCol === undefined || mailCol === undefined)
    throw new ImportError('BAD_FILE', 'The file needs a faculty ID column and an email column.');
  const pairs = new Map<string, string>();
  let skipped = 0;
  for (const r of table.rows) {
    const id = cleanId(r.cells[idCol] ?? '');
    const mail = checkEmail(r.cells[mailCol] ?? '', domains);
    if (id === '' || mail.result !== 'ok') skipped++;
    else pairs.set(id, mail.email);
  }
  return { pairs: [...pairs].map(([facultyId, email]) => ({ facultyId, email })), skipped };
}
