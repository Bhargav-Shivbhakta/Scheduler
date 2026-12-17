import { describe, expect, it } from 'vitest';
import { ImportError } from './errors';
import { parseCsv } from './csv';
import { csvOf, xlsxOf } from './fixtures.fakes';
import { MAX_FILE_BYTES, MAX_ROWS } from './limits';
import { findHeaderRow, parseTable } from './table';
import { columnIndex, parseXlsx } from './xlsx';
import { decode, requireSafeXml } from './xml';
import { listEntries, readEntry } from './zip';

const text = (s: string): Uint8Array => new TextEncoder().encode(s);
const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as ImportError).code;
  }
  return 'none';
};

describe('csv', () => {
  it('reads quoted cells, doubled quotes, CRLF and a BOM as plain text', () => {
    const rows = parseCsv(text('\ufeffa,"b,1","say ""hi"""\r\n01,2.0,x\n'));
    expect(rows).toEqual([
      ['a', 'b,1', 'say "hi"'],
      ['01', '2.0', 'x'],
    ]);
  });
  it('keeps a quoted newline inside one cell and handles a last row without a newline', () => {
    expect(parseCsv(text('"a\nb",c'))).toEqual([['a\nb', 'c']]);
  });
  it('refuses binary data, an unclosed quote and too many columns', () => {
    expect(code(() => parseCsv(new Uint8Array([97, 0, 98])))).toBe('BAD_FILE');
    expect(code(() => parseCsv(text('"abc')))).toBe('BAD_FILE');
    expect(code(() => parseCsv(text(Array(81).fill('x').join(','))))).toBe('BAD_FILE');
  });
  it('refuses more than the row limit', () => {
    const many = 'a\n'.repeat(MAX_ROWS + 20);
    expect(code(() => parseCsv(text(many)))).toBe('TOO_MANY_ROWS');
  });
  it('cuts a very long cell', () => {
    expect(parseCsv(text('x'.repeat(1000)))[0]?.[0]?.length).toBe(400);
  });
});

describe('xlsx', () => {
  const rows = [
    ['Subject', 'Catalog'],
    ['CS', '0100'],
  ];
  it('reads shared strings and inline strings as text, keeping leading zeros', () => {
    expect(parseXlsx(xlsxOf(rows))).toEqual(rows);
    expect(parseXlsx(xlsxOf(rows, { inline: true }))).toEqual(rows);
  });
  it('[R-IMP-014] reads values only: a formula cell is empty, never evaluated', () => {
    const out = parseXlsx(xlsxOf(rows, { formulas: ['1,1'] }));
    expect(out[1]).toEqual(['CS', '']);
  });
  it('decodes entities and ignores empty cells', () => {
    const out = parseXlsx(xlsxOf([['A&B', '', '<x>']]));
    expect(out[0]).toEqual(['A&B', '', '<x>']);
    expect(decode('&#65;&#x42;&bogus;&#0;')).toBe('AB&bogus;');
  });
  it('refuses a DOCTYPE or entity declaration', () => {
    expect(code(() => requireSafeXml('<!DOCTYPE x>'))).toBe('BAD_FILE');
    const bomb = xlsxOf(rows, { extraParts: {} });
    expect(parseXlsx(bomb).length).toBe(2);
  });
  it('reads a number as its text, a missing shared string as empty and a self-closing string', () => {
    const sheet = `<worksheet><sheetData><row><c r="A1"><v>3.5</v></c><c r="B1" t="s"><v>99</v></c><c r="C1" t="s"/><c r="D1" t="s"><v>1</v></c></row></sheetData></worksheet>`;
    const out = parseXlsx(
      xlsxOf([['x']], {
        extraParts: {
          'xl/worksheets/sheet1.xml': sheet,
          'xl/sharedStrings.xml': '<sst><si/><si><t>two</t></si></sst>',
        },
      }),
    );
    expect(out[0]).toEqual(['3.5', '', '', 'two']);
  });
  it('reads a workbook with no shared strings and rows or cells that are missing', () => {
    const sheet = `<worksheet><sheetData><row><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="C1" t="inlineStr"><is><t>c</t></is></c></row><row><c r="A3" t="inlineStr"><is><t>z</t></is></c></row></sheetData></worksheet>`;
    const bytes = xlsxOf([['x']], {
      extraParts: { 'xl/worksheets/sheet1.xml': sheet },
      omit: ['xl/sharedStrings.xml'],
    });
    expect(parseXlsx(bytes)).toEqual([['a', '', 'c'], [], ['z']]);
  });
  it('refuses a workbook with no worksheet part', () => {
    expect(code(() => parseXlsx(xlsxOf([['x']], { omit: ['xl/worksheets/sheet1.xml'] })))).toBe(
      'BAD_FILE',
    );
  });
  it('maps column letters', () => {
    expect(columnIndex('A')).toBe(0);
    expect(columnIndex('AA')).toBe(26);
  });
  it('refuses a workbook without a sheet', () => {
    const none = xlsxOf(rows);
    const broken = Buffer.from(none)
      .toString('latin1')
      .replaceAll('xl/worksheets/sheet1.xml', 'xl/worksheets/sheet1.txt!');
    expect(code(() => parseXlsx(Buffer.from(broken, 'latin1')))).toBe('BAD_FILE');
  });
  it('reads a stored (uncompressed) workbook', () => {
    expect(parseXlsx(xlsxOf(rows, { method: 0 }))).toEqual(rows);
  });
});

describe('zip safety', () => {
  const good = xlsxOf([['a']]);
  const patch = (fn: (v: DataView, b: Uint8Array) => void): Uint8Array => {
    const b = Uint8Array.from(good);
    fn(new DataView(b.buffer), b);
    return b;
  };
  const endAt = (b: Uint8Array): number => b.length - 22;
  it('refuses a file that is not a zip, a truncated one and a bad directory', () => {
    expect(code(() => listEntries(new Uint8Array([0x50, 0x4b, 1, 2, 3])))).toBe('BAD_FILE');
    expect(
      code(() =>
        listEntries(patch((v, b) => v.setUint32(v.getUint32(endAt(b) + 16, true), 0, true))),
      ),
    ).toBe('BAD_FILE');
  });
  it('refuses encrypted parts, ZIP64 sizes and too many parts', () => {
    const dir = (b: Uint8Array) => new DataView(b.buffer).getUint32(endAt(b) + 16, true);
    expect(code(() => listEntries(patch((v, b) => v.setUint16(dir(b) + 8, 1, true))))).toBe(
      'BAD_FILE',
    );
    expect(
      code(() => listEntries(patch((v, b) => v.setUint32(dir(b) + 24, 0xffffffff, true)))),
    ).toBe('BAD_FILE');
    expect(code(() => listEntries(patch((v, b) => v.setUint16(endAt(b) + 10, 5000, true))))).toBe(
      'BAD_FILE',
    );
  });
  it('[R-IMP-014] refuses a workbook over 50 MB once unzipped', () => {
    const dir = (b: Uint8Array) => new DataView(b.buffer).getUint32(endAt(b) + 16, true);
    expect(
      code(() => listEntries(patch((v, b) => v.setUint32(dir(b) + 24, 60 * 1024 * 1024, true)))),
    ).toBe('FILE_TOO_LARGE');
  });
  it('does not trust the declared size: a part that inflates past it is refused', () => {
    const entries = listEntries(good);
    const sheet = entries.find((e) => e.name.includes('sheet1')) as (typeof entries)[number];
    expect(code(() => readEntry(good, { ...sheet, size: 3 }))).toBe('BAD_FILE');
  });
  it('refuses an unknown compression method and a bad local header', () => {
    const entries = listEntries(good);
    const e = entries[0] as (typeof entries)[number];
    expect(code(() => readEntry(good, { ...e, method: 9 }))).toBe('BAD_FILE');
    expect(code(() => readEntry(good, { ...e, offset: 5 }))).toBe('BAD_FILE');
    expect(code(() => readEntry(good, { ...e, compressedSize: 99999 }))).toBe('BAD_FILE');
    expect(code(() => readEntry(good, { ...e, offset: good.length + 10 }))).toBe('BAD_FILE');
  });
  it('refuses cells with no position, columns past the limit and absurd row numbers', () => {
    const sheet = (ref: string) =>
      xlsxOf([['a']], {
        extraParts: {
          'xl/worksheets/sheet1.xml': `<worksheet><sheetData><row><c ${ref} t="inlineStr"><is><t>a</t></is></c></row></sheetData></worksheet>`,
        },
      });
    expect(code(() => parseXlsx(sheet('q="A1"')))).toBe('BAD_FILE');
    expect(code(() => parseXlsx(sheet('r="ZZ1"')))).toBe('BAD_FILE');
    expect(code(() => parseXlsx(sheet('r="A9999999"')))).toBe('TOO_MANY_ROWS');
  });
});

describe('table', () => {
  it('[R-IMP-004] finds the real header row instead of assuming row 1', () => {
    const file = csvOf([
      ['Spring 27 export', ''],
      ['Subject', 'Catalog', 'Component'],
      ['CS', '1', 'LEC'],
    ]);
    const t = parseTable(file);
    expect(t.headerRow).toBe(2);
    expect(t.headers).toEqual(['Subject', 'Catalog', 'Component']);
    expect(t.rows).toEqual([{ n: 3, cells: ['CS', '1', 'LEC'] }]);
  });
  it('falls back to row 1 and skips blank rows', () => {
    expect(findHeaderRow([['x', 'y']])).toBe(0);
    const t = parseTable(
      csvOf([
        ['x', 'y'],
        ['', ''],
        ['1', '2'],
      ]),
    );
    expect(t.rows).toEqual([{ n: 3, cells: ['1', '2'] }]);
  });
  it('[R-IMP-001] reads a CSV and an XLSX the same way', () => {
    const rows = [
      ['Subject', 'Catalog'],
      ['CS', '1'],
    ];
    expect(parseTable(xlsxOf(rows))).toEqual(parseTable(csvOf(rows)));
  });
  it('[R-IMP-014] refuses an empty file, one over 5 MB and a headerless sheet', () => {
    expect(code(() => parseTable(new Uint8Array()))).toBe('BAD_FILE');
    expect(code(() => parseTable(new Uint8Array(MAX_FILE_BYTES + 1)))).toBe('FILE_TOO_LARGE');
    expect(code(() => parseTable(text(',,\n1,2,3')))).toBe('BAD_FILE');
  });
  it('[R-IMP-014] refuses more than 20 000 data rows', () => {
    const body = 'subject,catalog\n' + 'a,b\n'.repeat(MAX_ROWS + 1);
    expect(code(() => parseTable(text(body)))).toBe('TOO_MANY_ROWS');
  });
});
