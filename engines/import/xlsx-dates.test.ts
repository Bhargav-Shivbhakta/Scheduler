import { expect, it } from 'vitest';
import { put, SCHEDULE_HEADER, xlsxOf } from './fixtures.fakes';
import { lecture, TERM, TERM_ID, worldWithDirectory } from './flow.helpers.fakes';
import { startImport } from './start';
import { UNIT_PATH } from './testing.fakes';
import { parseXlsx } from './xlsx';

const grid = (...cells: string[]) => [['Notes'], ...cells.map((c) => [c])];

it('[R-IMP-012] a date-formatted Excel cell becomes an ISO date', () => {
  const rows = parseXlsx(xlsxOf(grid('36892', '37000.75'), { dates: ['1,0', '2,0'] }));
  expect(rows.slice(1)).toEqual([['2001-01-01'], ['2001-04-19']]);
});
it('[R-IMP-012] a custom date format counts, a time-only or number format does not', () => {
  const date = parseXlsx(xlsxOf(grid('36892'), { dates: ['1,0'], dateFormat: 'mm/dd/yyyy' }));
  expect(date[1]).toEqual(['2001-01-01']);
  const month = parseXlsx(xlsxOf(grid('36892'), { dates: ['1,0'], dateFormat: '[$-409]mmm;@' }));
  expect(month[1]).toEqual(['2001-01-01']);
  for (const format of ['h:mm AM/PM', '0.00', '"day "0', 'mm:ss'])
    expect(parseXlsx(xlsxOf(grid('36892'), { dates: ['1,0'], dateFormat: format }))[1]).toEqual([
      '36892',
    ]);
});
it('[R-IMP-012] a number outside a date style, or below 1, stays as it was', () => {
  expect(parseXlsx(xlsxOf(grid('36892')))[1]).toEqual(['36892']);
  expect(parseXlsx(xlsxOf(grid('0.5'), { dates: ['1,0'] }))[1]).toEqual(['0.5']);
});
it('[R-IMP-012] a workbook with no styles part reads numbers as they are', () => {
  expect(parseXlsx(xlsxOf(grid('36892'), { omit: ['xl/styles.xml'] }))[1]).toEqual(['36892']);
});

async function startWith(cells: string[]) {
  const w = worldWithDirectory();
  const header = [...SCHEDULE_HEADER, 'Notes'];
  const body = cells.map((c, i) => [...lecture(String(i + 1)), c]);
  const rows = [header, ...body];
  const dates = cells.map((_, i) => `${i + 1},${header.length - 1}`);
  const fileRef = put(w.files, xlsxOf(rows, { dates }), 'x1');
  const input = { unitPath: UNIT_PATH, kind: 'schedule', fileRef, termId: TERM_ID, term: TERM };
  return { r: await startImport(w.admin, input, w.deps), w };
}
it('[R-IMP-012] more than 3 Excel birth dates in an unread column refuse the whole file', async () => {
  const { r, w } = await startWith(['36892', '36893', '36894', '36895']);
  expect(r).toMatchObject({ status: 'refused', refusal: 'demographic' });
  expect(w.files.files.size).toBe(0);
});
it('[R-IMP-012] three Excel dates in an unread column are accepted', async () => {
  const { r } = await startWith(['36892', '36893', '36894']);
  expect(r.status).toBe('review');
});
it('[R-IMP-012] a malformed styles part never turns a number into a date', () => {
  const styles = (body: string) => ({ 'xl/styles.xml': `<styleSheet>${body}</styleSheet>` });
  const odd = styles(
    '<numFmts><numFmt numFmtId="1"/><numFmt formatCode="d"/></numFmts><cellXfs><xf numFmtId="164"/><xf/></cellXfs>',
  );
  expect(parseXlsx(xlsxOf(grid('36892'), { dates: ['1,0'], extraParts: odd }))[1]).toEqual([
    '36892',
  ]);
  const none = styles('<numFmts/>');
  expect(parseXlsx(xlsxOf(grid('36892'), { dates: ['1,0'], extraParts: none }))[1]).toEqual([
    '36892',
  ]);
  expect(parseXlsx(xlsxOf(grid('abc'), { dates: ['1,0'] }))[1]).toEqual(['abc']);
});
it('[R-IMP-012] a cell with the d type keeps only its date part', () => {
  const sheet =
    '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Notes</t></is></c></row><row r="2"><c r="A2" t="d"><v>2001-01-01T00:00:00</v></c><c r="B2"><v>5</v></c></row></sheetData></worksheet>';
  const rows = parseXlsx(xlsxOf([['x']], { extraParts: { 'xl/worksheets/sheet1.xml': sheet } }));
  expect(rows[1]).toEqual(['2001-01-01', '5']);
});
