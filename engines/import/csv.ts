import { ImportError } from './errors';
import { MAX_CELL_CHARS, MAX_COLUMNS, MAX_ROWS, HEADER_SEARCH_ROWS } from './limits';

const bad = (why: string): ImportError =>
  new ImportError('BAD_FILE', `The file is not valid (${why}).`);

/** Parses RFC 4180 text into rows of strings. A cell is always text; nothing is evaluated. */
export function parseCsv(bytes: Uint8Array): string[][] {
  if (bytes.includes(0)) throw bad('binary data');
  let text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    if (row.length >= MAX_COLUMNS) throw bad('too many columns');
    row.push(cell.slice(0, MAX_CELL_CHARS));
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
    if (rows.length > MAX_ROWS + HEADER_SEARCH_ROWS)
      throw new ImportError('TOO_MANY_ROWS', 'The file has too many rows.');
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') endCell();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else cell += ch;
  }
  if (quoted) throw bad('unclosed quote');
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}
