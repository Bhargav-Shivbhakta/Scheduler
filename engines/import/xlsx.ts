import { ImportError } from './errors';
import { MAX_CELL_CHARS, MAX_COLUMNS, MAX_ROWS, HEADER_SEARCH_ROWS } from './limits';
import { listEntries, readEntry } from './zip';
import type { ZipEntry } from './zip';
import { decode, requireSafeXml, textOf } from './xml';

const bad = (): ImportError => new ImportError('BAD_FILE', 'The workbook is not valid.');

function partText(bytes: Uint8Array, entry: ZipEntry): string {
  return requireSafeXml(new TextDecoder('utf-8', { fatal: false }).decode(readEntry(bytes, entry)));
}

function sharedStrings(bytes: Uint8Array, entries: readonly ZipEntry[]): string[] {
  const part = entries.find((e) => e.name === 'xl/sharedStrings.xml');
  if (part === undefined) return [];
  const xml = partText(bytes, part);
  return [...xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\s*\/>/g)].map((m) =>
    textOf(m[1] ?? ''),
  );
}

const BUILT_IN_DATES = new Set([14, 15, 16, 17, 22]);

/** A custom number format that shows a date: it has a day or year, or a month with no clock part. */
function isDateFormat(code: string): boolean {
  const c = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '').toLowerCase();
  return /[dy]/.test(c) || (c.includes('m') && !/[hs]/.test(c));
}

/** Style numbers (cell `s` values) whose number format is a date (T-61 (3)). */
function dateStyles(bytes: Uint8Array, entries: readonly ZipEntry[]): ReadonlySet<number> {
  const part = entries.find((e) => e.name === 'xl/styles.xml');
  const out = new Set<number>();
  if (part === undefined) return out;
  const xml = partText(bytes, part);
  const custom = new Map<number, boolean>();
  for (const m of xml.matchAll(/<numFmt\b([^>]*)\/?>/g)) {
    const id = /\bnumFmtId="(\d+)"/.exec(m[1] as string)?.[1];
    const code = /\bformatCode="([^"]*)"/.exec(m[1] as string)?.[1];
    if (id !== undefined && code !== undefined) custom.set(Number(id), isDateFormat(decode(code)));
  }
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)?.[1] ?? '';
  [...xfs.matchAll(/<xf\b([^>]*)/g)].forEach((m, i) => {
    const id = Number(/\bnumFmtId="(\d+)"/.exec(m[1] as string)?.[1] ?? 0);
    if (BUILT_IN_DATES.has(id) || custom.get(id) === true) out.add(i);
  });
  return out;
}

/** An Excel serial day number as an ISO date (the 1900 leap-year bug is why the epoch is Dec 30). */
function isoOfSerial(serial: number): string {
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function firstSheet(entries: readonly ZipEntry[]): ZipEntry {
  const sheets = entries
    .filter((e) => /^xl\/worksheets\/[^/]+\.xml$/.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const first = sheets[0];
  if (first === undefined) throw bad();
  return first;
}

/** Column letters to a zero-based index (A=0, AA=26). */
export function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export interface Cell {
  readonly row: number;
  readonly col: number;
  readonly text: string;
}

/**
 * One cell's value as text. A formula cell reads as empty: formulas are never evaluated and
 * their cached results are not trusted (R-IMP-014).
 */
function cellValue(
  attrs: string,
  inner: string,
  strings: readonly string[],
  dates: ReadonlySet<number>,
): string {
  if (/<f[\s>/]/.test(inner)) return '';
  const type = /\bt="([^"]*)"/.exec(attrs)?.[1];
  if (type === 'inlineStr') return textOf(inner);
  const raw = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner)?.[1];
  if (raw === undefined) return '';
  if (type === 's') return strings[Number.parseInt(raw, 10)] ?? '';
  if (type === 'd') return decode(raw).slice(0, 10);
  const style = /\bs="(\d+)"/.exec(attrs)?.[1];
  const serial = Number(raw);
  if (style !== undefined && dates.has(Number(style)) && Number.isFinite(serial) && serial >= 1)
    return isoOfSerial(serial);
  return decode(raw);
}

function cellsOf(xml: string, strings: readonly string[], dates: ReadonlySet<number>): Cell[] {
  const out: Cell[] = [];
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const ref = /\br="([A-Z]{1,3})(\d{1,7})"/.exec(m[1] as string);
    if (ref === null) throw bad();
    const row = Number.parseInt(ref[2] as string, 10) - 1;
    const col = columnIndex(ref[1] as string);
    if (row > MAX_ROWS + HEADER_SEARCH_ROWS)
      throw new ImportError('TOO_MANY_ROWS', 'The file has too many rows.');
    if (col >= MAX_COLUMNS) throw bad();
    out.push({
      row,
      col,
      text: cellValue(m[1] as string, m[2] ?? '', strings, dates).slice(0, MAX_CELL_CHARS),
    });
  }
  return out;
}

/** The first sheet of a workbook as rows of text; formulas are ignored. */
export function parseXlsx(bytes: Uint8Array): string[][] {
  const entries = listEntries(bytes);
  const strings = sharedStrings(bytes, entries);
  const cells = cellsOf(partText(bytes, firstSheet(entries)), strings, dateStyles(bytes, entries));
  const rows: string[][] = [];
  for (const c of cells) {
    const row = (rows[c.row] ??= []);
    while (row.length < c.col) row.push('');
    row[c.col] = c.text;
  }
  return Array.from(rows, (r) => r ?? []);
}
