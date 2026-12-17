import { ImportError } from './errors';
import { HEADER_SEARCH_ROWS, MAX_FILE_BYTES, MAX_ROWS } from './limits';
import { KNOWN_HEADERS, normalize } from './headers';
import { parseCsv } from './csv';
import { parseXlsx } from './xlsx';

export interface Table {
  readonly headers: readonly string[];
  readonly rows: readonly SheetRow[];
  /** 1-based sheet row of the headers (R-IMP-004). */
  readonly headerRow: number;
}

/** A non-empty data row with its 1-based sheet row number. */
export interface SheetRow {
  readonly n: number;
  readonly cells: readonly string[];
}

/** The first row in the top of the sheet with two or more recognised headers; else row 1. */
// @rule R-IMP-004
export function findHeaderRow(raw: readonly (readonly string[])[]): number {
  const top = raw.slice(0, HEADER_SEARCH_ROWS);
  const at = top.findIndex((r) => r.filter((c) => KNOWN_HEADERS.has(normalize(c))).length >= 2);
  return at === -1 ? 0 : at;
}

const isZip = (b: Uint8Array): boolean => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b;

/** Parses an uploaded CSV or XLSX into text cells (R-IMP-001, R-IMP-014). */
// @rule R-IMP-001
// @rule R-IMP-014
export function parseTable(bytes: Uint8Array): Table {
  if (bytes.length < 1) throw new ImportError('BAD_FILE', 'The file is empty.');
  if (bytes.length > MAX_FILE_BYTES)
    throw new ImportError('FILE_TOO_LARGE', 'The file is larger than 5 MB.');
  const raw = isZip(bytes) ? parseXlsx(bytes) : parseCsv(bytes);
  const at = findHeaderRow(raw);
  const header = raw[at];
  if (header === undefined || header.every((c) => c.trim() === ''))
    throw new ImportError('BAD_FILE', 'The file has no header row.');
  const rows = raw
    .map((cells, i) => ({ n: i + 1, cells }))
    .slice(at + 1)
    .filter((r) => r.cells.some((c) => c.trim() !== ''));
  if (rows.length > MAX_ROWS) throw new ImportError('TOO_MANY_ROWS', 'The file has too many rows.');
  return { headers: header.map((c) => c.trim()), rows, headerRow: at + 1 };
}
