import { invalidInput } from './errors';

export type Cell = string | number | null;

/** A cell that starts with one of these is read as a formula by spreadsheets (R13-5 e). */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Prefixes `'` when text could run as a formula. Numbers never reach this: they are whole minutes. */
// @rule R-RPT-007
export function neutralise(text: string): string {
  return FORMULA_START.test(text) ? `'${text}` : text;
}

function cellText(cell: Cell): string {
  if (cell === null) return '';
  if (typeof cell === 'number') {
    if (!Number.isSafeInteger(cell) || cell < 0)
      throw invalidInput('A number cell must be a whole number.');
    return String(cell);
  }
  const text = neutralise(cell);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** RFC 4180 lines joined by CRLF; every text cell is neutralised, every number is a whole number. */
export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return `${rows.map((r) => r.map(cellText).join(',')).join('\r\n')}\r\n`;
}
