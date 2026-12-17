import { deflateRawSync } from 'node:zlib';
import type { FakeFiles } from './testing.fakes';
import { ORG, UNIT } from './testing.fakes';

const quote = (c: string): string => (/[",\n\r]/.test(c) ? `"${c.replaceAll('"', '""')}"` : c);

/** Generated CSV text; never a real export. */
export const csvOf = (rows: readonly (readonly string[])[]): Uint8Array =>
  new TextEncoder().encode(rows.map((r) => r.map(quote).join(',')).join('\n'));

const esc = (t: string): string => t.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const letters = (i: number): string =>
  (i >= 26 ? letters(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

function crc(buf: Uint8Array): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function entry(name: string, text: string, method: number, offset: number) {
  const enc = new TextEncoder();
  const raw = enc.encode(text);
  const data = method === 8 ? deflateRawSync(raw) : raw;
  const nameBytes = enc.encode(name);
  const local = new Uint8Array(30 + nameBytes.length + data.length);
  const v = new DataView(local.buffer);
  v.setUint32(0, 0x04034b50, true);
  v.setUint16(8, method, true);
  v.setUint32(14, crc(raw), true);
  v.setUint32(18, data.length, true);
  v.setUint32(22, raw.length, true);
  v.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  local.set(data, 30 + nameBytes.length);
  const dir = new Uint8Array(46 + nameBytes.length);
  const d = new DataView(dir.buffer);
  d.setUint32(0, 0x02014b50, true);
  d.setUint16(10, method, true);
  d.setUint32(16, crc(raw), true);
  d.setUint32(20, data.length, true);
  d.setUint32(24, raw.length, true);
  d.setUint16(28, nameBytes.length, true);
  d.setUint32(42, offset, true);
  dir.set(nameBytes, 46);
  return { local, dir };
}

function zip(parts: Record<string, string>, method = 8): Uint8Array {
  const locals: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(parts)) {
    const e = entry(name, text, method, offset);
    locals.push(e.local);
    central.push(e.dir);
    offset += e.local.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, central.length, true);
  e.setUint16(10, central.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  return Buffer.concat([...locals, ...central, end]);
}

export interface XlsxOptions {
  /** Cells at these "row,col" positions get a formula (cached value included). */
  readonly formulas?: readonly string[];
  readonly inline?: boolean;
  /** Cells at these "row,col" positions are Excel dates: the text is a serial number, style 1 is a date. */
  readonly dates?: readonly string[];
  /** Custom number format for style 1 (default: built-in format 14). */
  readonly dateFormat?: string;
  readonly extraParts?: Record<string, string>;
  readonly method?: number;
  /** Part names left out of the archive. */
  readonly omit?: readonly string[];
}

function stylesXml(format: string | undefined): string {
  const fmt =
    format === undefined
      ? '<numFmts count="0"/>'
      : `<numFmts count="1"><numFmt numFmtId="164" formatCode="${format}"/></numFmts>`;
  const id = format === undefined ? 14 : 164;
  return `<?xml version="1.0"?><styleSheet>${fmt}<cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="${id}"/></cellXfs></styleSheet>`;
}

/** A minimal generated workbook: one sheet, shared strings, optional formula cells. */
export function xlsxOf(rows: readonly (readonly string[])[], o: XlsxOptions = {}): Uint8Array {
  const shared: string[] = [];
  const cells = (r: readonly string[], ri: number) =>
    r
      .map((text, ci) => {
        const ref = `${letters(ci)}${ri + 1}`;
        if (o.formulas?.includes(`${ri},${ci}`)) return `<c r="${ref}"><f>1+1</f><v>2</v></c>`;
        if (o.dates?.includes(`${ri},${ci}`)) return `<c r="${ref}" s="1"><v>${text}</v></c>`;
        if (text === '') return `<c r="${ref}"/>`;
        if (o.inline === true)
          return `<c r="${ref}" t="inlineStr"><is><t>${esc(text)}</t></is></c>`;
        shared.push(text);
        return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`;
      })
      .join('');
  const sheetRows = rows.map((r, i) => `<row r="${i + 1}">${cells(r, i)}</row>`).join('');
  const sheet = `<?xml version="1.0"?><worksheet><sheetData>${sheetRows}</sheetData></worksheet>`;
  const strings = `<?xml version="1.0"?><sst>${shared.map((t) => `<si><t>${esc(t)}</t></si>`).join('')}</sst>`;
  const parts = {
    'xl/workbook.xml': '<workbook/>',
    'xl/worksheets/sheet1.xml': sheet,
    'xl/sharedStrings.xml': strings,
    ...(o.dates === undefined ? {} : { 'xl/styles.xml': stylesXml(o.dateFormat) }),
    ...o.extraParts,
  };
  const kept = Object.fromEntries(
    Object.entries(parts).filter(([name]) => !o.omit?.includes(name)),
  );
  return zip(kept, o.method ?? 8);
}

export const SCHEDULE_HEADER = [
  'Subject',
  'Catalog',
  'Class Nbr',
  'Section',
  'Component',
  'Faculty ID',
  'Standard Meeting Pattern',
  'Time Start',
  'Time End',
  'Facil ID',
  'Tot Enrl',
];
export type Row = readonly string[];

/** A schedule row: subject, catalog, class number, section, component, faculty, days, start, end, room, size. */
export const sched = (
  r: Partial<Record<number, string>> & { 0: string; 1: string; 2: string },
): Row => SCHEDULE_HEADER.map((_, i) => r[i] ?? '');

export const ROSTER_HEADER = [
  'Name',
  'Email',
  'Class Nbr',
  'Section',
  'Days',
  'Time Start',
  'Time End',
];

export function put(files: FakeFiles, bytes: Uint8Array, name = 'f1'): string {
  const ref = `orgs/${ORG}/imports/${UNIT}/${name}`;
  files.files.set(ref, bytes);
  return ref;
}

/** The value, or a failed test when it is missing (replaces a non-null assertion). */
export function must<T>(value: T | null | undefined): T {
  if (value === undefined || value === null) throw new Error('expected a value');
  return value;
}
