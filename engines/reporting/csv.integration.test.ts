import { must } from './testing.must';
import { expect, it } from 'vitest';
import {
  neutralise,
  publishExport,
  summaryToCsv,
  toCsv,
  unwrapRead,
  weeklySummaryCsv,
} from './index';
import { FakeBucket } from './testing.bucket.fakes';
import {
  COPY,
  NOW,
  ORG,
  UNIT_PATH,
  admin,
  codeOf,
  ctxOf,
  fact,
  fakeSource,
  makeWorld,
} from './testing.fakes';

const IN = { unitPath: UNIT_PATH, weekKey: '2027-W13', monthKey: '2027-04', acknowledged: true };
const at = (day: number) => Date.UTC(2027, 3, day, 17, 0);

async function build(facts = [fact({ startsAt: at(1) })]) {
  const w = makeWorld();
  const source = fakeSource({ [UNIT_PATH]: facts });
  const out = await w.run((s) =>
    weeklySummaryCsv(admin(), IN, s, { source, copy: COPY, fileId: 'f1' }),
  );
  return { w, file: unwrapRead(out) };
}

it('[R-RPT-007] neutralises every cell that could run as a formula, tab and carriage return included', () => {
  for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=x', '\r=x'])
    expect(neutralise(bad)).toBe(`'${bad}`);
  for (const ok of ['Avery', "'x", '1', '']) expect(neutralise(ok)).toBe(ok);
  expect(toCsv([['=cmd|calc', 'a,b', 'say "hi"', 'line\nbreak', null, 5]])).toBe(
    '\'=cmd|calc,"a,b","say ""hi""","line\nbreak",,5\r\n',
  );
});

it('[R-RPT-007] writes minutes as whole numbers only', async () => {
  for (const n of [-1, 1.5, Number.NaN, 2 ** 60])
    expect(await codeOf(Promise.resolve().then(() => toCsv([[n]])))).toBe('INVALID_INPUT');
});

it('[R-RPT-010] row 1 is the notice, then the time, the headings, the rows and the subtotals', async () => {
  const { file } = await build();
  const lines = file.text.trim().split('\r\n');
  expect(lines[0]).toBe(COPY.notice);
  expect(lines[1]).toBe('Not final. Ready on 2027-04-06.');
  expect(lines[2]).toMatch(/^Generated 2027-04-01 /);
  expect(lines[3]).toBe(
    'Name,Course,Title,Date,Scheduled start,Scheduled end,Checked in at,How checked in,Confirmed by,Status,Minutes,Can still change,Updated',
  );
  expect(lines[4]).toBe(
    'Avery Quinn,CS 160,Midterm 2,2027-04-01,10:00,11:50,2027-04-01 09:50,By code,,Checked in,150,,',
  );
  expect(lines).toHaveLength(9);
});

it('[R-RPT-010] the totals say scheduled minutes, in this unit only, and "so far" until the month is closed (L13-5)', async () => {
  const { file } = await build();
  const heads = file.text
    .trim()
    .split('\r\n')
    .slice(5)
    .map((l) => l.replace(/,+\d+,*$/, '').replace(/^Avery Quinn,,/, ''));
  expect(heads).toEqual([
    '"Scheduled minutes, this part in Computer Science only"',
    '"Scheduled minutes of shifts with a check-in, this part in Computer Science only"',
    '"Scheduled minutes, April 2027 so far in Computer Science only"',
    '"Scheduled minutes of shifts with a check-in, April 2027 so far in Computer Science only"',
  ]);
});

it('[R-RPT-010] after the summary is ready the file has no Not final row', async () => {
  const w = makeWorld();
  w.clock = Date.UTC(2027, 3, 7, 12, 0);
  const source = fakeSource({ [UNIT_PATH]: [fact({ startsAt: at(1) })] });
  const file = unwrapRead(
    await w.run((s) => weeklySummaryCsv(admin(), IN, s, { source, copy: COPY, fileId: 'f1' })),
  );
  expect(file.text).not.toMatch(/Not final/);
  expect(file.text.split('\r\n')[1]).toMatch(/^Generated 2027-04-07 /);
});

it('[R-RPT-007] neutralises a name that starts with a formula character, and uses the screen\u2019s labels', async () => {
  const w = makeWorld();
  w.store.seed(`orgs/${ORG}/people/w1`, { displayName: '=HYPERLINK("x")', status: 'active' });
  const source = fakeSource({
    [UNIT_PATH]: [fact({ startsAt: at(1), status: 'missing', method: null, checkedInAt: null })],
  });
  const file = unwrapRead(
    await w.run((s) => weeklySummaryCsv(admin(), IN, s, { source, copy: COPY, fileId: 'f1' })),
  );
  expect(file.text).toContain(`"'=HYPERLINK(""x"")",CS 160`);
  expect(file.text).toContain('No check-in recorded');
  expect(file.text).not.toMatch(/no[- _]?show/i);
});

it('[R-RPT-007] names the file by unit and week, never by a person, and stores it under the unit', async () => {
  const { file } = await build();
  expect(file.fileName).toBe('summary-u1-2027-W13-2027-04.csv');
  expect(file.objectName).toBe('exports/o1/u1/f1.csv');
  expect(file.fileName).not.toMatch(/Avery|Quinn/);
});

it('[R-RPT-007] needs the handling confirmation, the same role, and logs the read as an export read', async () => {
  const w = makeWorld();
  const source = fakeSource({ [UNIT_PATH]: [fact({ startsAt: at(1) })] });
  const deps = { source, copy: COPY, fileId: 'f1' };
  expect(
    await codeOf(w.run((s) => weeklySummaryCsv(admin(), { ...IN, acknowledged: false }, s, deps))),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(
      w.run((s) => weeklySummaryCsv(admin(), { ...IN, acknowledged: undefined }, s, deps)),
    ),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(w.run((s) => weeklySummaryCsv(admin(), IN, s, { ...deps, fileId: '../x' }))),
  ).toBe('INVALID_INPUT');
  const denied = await w.run((s) => weeklySummaryCsv(ctxOf('h1', 'host'), IN, s, deps));
  expect(denied.ok).toBe(false);
  expect(source.calls).toEqual([]);
  await w.run((s) => weeklySummaryCsv(admin(), IN, s, deps));
  const read = must(w.audit().find((e) => e['action'] === 'read'));
  expect(read).toMatchObject({ purpose: 'timesheet_review', subjectIds: ['w1'] });
  expect(String(read['target'])).toContain('/exports/');
});

it('[R-RPT-007] the signed link lasts 15 minutes at most and carries the file name', async () => {
  const { file } = await build();
  const bucket = new FakeBucket();
  const link = await publishExport(file, bucket, () => new Date(NOW));
  expect(Date.parse(link.expiresAt) - NOW).toBe(15 * 60_000);
  expect(bucket.links[0]).toMatchObject({
    name: 'exports/o1/u1/f1.csv',
    fileName: file.fileName,
    expiresAtMs: NOW + 900_000,
  });
  expect(bucket.objects.get(file.objectName)?.text).toBe(file.text);
});

it('summaryToCsv of an empty summary is the notice, the time and the headings', async () => {
  const { file } = await build([]);
  expect(file.text.trim().split('\r\n')).toHaveLength(4);
  expect(
    summaryToCsv({ notice: 'n', generatedLabel: 'g', banner: null, people: [] } as never),
  ).toContain('n\r\ng\r\nName,');
  expect(
    summaryToCsv({ notice: 'n', generatedLabel: 'g', banner: 'b', people: [] } as never),
  ).toContain('n\r\nb\r\ng\r\nName,');
});
