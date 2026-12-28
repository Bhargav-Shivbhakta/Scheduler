import { expect, it } from 'vitest';
import { csvOf, SCHEDULE_HEADER, sched } from './fixtures.fakes';
import { analyzeBytes } from './run-analysis';
import type { Outcome } from './run-analysis';
import { FakeDirectory } from './testing.fakes';
import type { CourseRow, Issue } from './types';
const domains = ['campus.test'];
const dir = new FakeDirectory();
dir.map.set('0012345', 'prof.one@campus.test');
dir.map.set('0099999', 'someone@elsewhere.test');
const run = (
  kind: 'schedule' | 'enrollment' | 'roster',
  rows: readonly (readonly string[])[],
  mapping = {},
) => analyzeBytes(kind, csvOf(rows), mapping, { orgId: 'o1', domains, facultyEmails: dir.map });
const parsed = (o: Outcome) => {
  if (o.refused !== null) throw new Error('refused');
  return o;
};
const codes = (issues: readonly Issue[]) => issues.map((i) => i.code);

const lec = (nbr: string, extra: Record<number, string> = {}) =>
  sched({
    0: 'CS',
    1: '160',
    2: nbr,
    3: '01',
    4: 'LEC',
    5: '0012345',
    6: 'MW',
    7: '09:30 AM',
    8: '10:45 AM',
    9: 'GMCS 333',
    10: '40',
    ...extra,
  });

it('reads a clean schedule with no issue that needs action', async () => {
  const out = parsed(await run('schedule', [SCHEDULE_HEADER, lec('1001')]));
  expect(out.issues.filter((i) => i.severity !== 'info')).toEqual([]);
  const row = out.staged[0] as CourseRow;
  expect(row.instructorEmail).toBe('prof.one@campus.test');
  expect(row.meetings).toHaveLength(2);
  expect(row.noEvents).toBe(false);
});
it('[R-IMP-010] reads the faculty ID as text (leading zeros kept) and maps it to an email', async () => {
  const d = new FakeDirectory();
  d.map.set('0012345', 'prof.one@campus.test');
  const out = await analyzeBytes(
    'schedule',
    csvOf([SCHEDULE_HEADER, lec('1001')]),
    {},
    {
      orgId: 'o1',
      domains,
      facultyEmails: d.map,
    },
  );
  const row = (out.refused === null ? out.staged[0] : undefined) as CourseRow;
  expect(row.instructorEmail).toBe('prof.one@campus.test');
});
it('[R-IMP-011] never keeps or echoes a faculty ID, in staged rows or in issues', async () => {
  const out = parsed(
    await run('schedule', [SCHEDULE_HEADER, lec('1001'), lec('1002', { 5: '0077777' })]),
  );
  const dump = JSON.stringify([out.staged, out.issues]);
  expect(dump).not.toContain('0012345');
  expect(dump).not.toContain('0077777');
  expect(out.issues.find((i) => i.code === 'INSTRUCTOR_UNMATCHED')?.row).toBe(3);
});
it('[R-IMP-003] flags a missing Class Nbr or Section column', async () => {
  const header = SCHEDULE_HEADER.filter((h) => h !== 'Class Nbr' && h !== 'Section');
  const row = ['CS', '160', 'LEC', '0012345', 'MW', '09:30 AM', '10:45 AM', 'GMCS 333', '40'];
  const out = parsed(await run('schedule', [header, row]));
  expect(codes(out.issues)).toEqual(
    expect.arrayContaining(['MISSING_CLASS_NBR', 'MISSING_SECTION']),
  );
  expect(out.issues.find((i) => i.code === 'MISSING_SECTION')?.fixes).toEqual([
    'map_column',
    'accept',
  ]);
});
it('a missing required column is a blocking issue and an unknown column is only named by letter', async () => {
  const out = parsed(
    await run('schedule', [
      ['Subject', 'Mystery'],
      ['CS', 'x'],
    ]),
  );
  const missing = out.issues.filter((i) => i.code === 'MISSING_REQUIRED_COLUMN');
  expect(missing.every((i) => i.severity === 'blocking')).toBe(true);
  const ignored = out.issues.find((i) => i.code === 'COLUMN_IGNORED');
  expect(ignored?.column).toBe('B');
  expect(JSON.stringify(out.issues)).not.toContain('Mystery');
});
it('[R-IMP-005] "ARR" is no fixed time and bad times are blocking', async () => {
  const out = parsed(
    await run('schedule', [
      SCHEDULE_HEADER,
      lec('1', { 6: 'ARR', 7: '', 8: '' }),
      lec('2', { 7: 'noon' }),
      lec('3', { 6: 'ZZ' }),
    ]),
  );
  expect((out.staged[0] as CourseRow).noFixedTime).toBe(true);
  const bad = out.issues.filter((i) => i.code === 'BAD_TIME');
  expect(bad.map((i) => i.column)).toEqual(['H', 'G']);
  expect(bad[0]?.fixes).toEqual(['skip_row']);
});
it('[R-IMP-006] merges paired lab rows so students count once', async () => {
  const lab = (nbr: string, room: string) => lec(nbr, { 4: 'LAB', 9: room, 2: '' });
  const out = parsed(
    await run('schedule', [SCHEDULE_HEADER, lab('', 'GMCS 101'), lab('', 'ONLINE')]),
  );
  expect(out.merged).toBe(1);
  const [a, b] = out.staged as CourseRow[];
  expect([a?.skipped, b?.skipped]).toEqual([false, true]);
  expect(a?.merged).toBe(true);
  expect(out.issues.filter((i) => i.severity !== 'info')).toEqual([]);
});
it('[R-IMP-007] only LEC, LED and LLC can have events; LAB and TAC are busy time only', async () => {
  const out = parsed(
    await run('schedule', [
      SCHEDULE_HEADER,
      lec('1', { 4: 'LLC' }),
      lec('2', { 4: 'LAB' }),
      lec('3', { 4: 'TAC' }),
      lec('4', { 4: 'LED' }),
    ]),
  );
  expect((out.staged as CourseRow[]).map((r) => r.noEvents)).toEqual([false, true, true, false]);
});
it('[R-IMP-008] flags a lecture with no instructor, but not a lab', async () => {
  const out = parsed(
    await run('schedule', [SCHEDULE_HEADER, lec('1', { 5: '' }), lec('2', { 5: '', 4: 'LAB' })]),
  );
  const none = out.issues.filter((i) => i.code === 'NO_INSTRUCTOR');
  expect(none).toHaveLength(1);
  expect(none[0]?.fixes).toEqual(['assign_instructor', 'mark_no_events', 'accept']);
});
it('[R-IMP-009] flags a large ONLINE lecture for the instructor to confirm', async () => {
  const out = parsed(
    await run('schedule', [
      SCHEDULE_HEADER,
      lec('1', { 9: 'ONLINE', 10: '75' }),
      lec('2', { 9: 'ONLINE', 10: '12' }),
    ]),
  );
  const large = out.issues.filter((i) => i.code === 'LARGE_ONLINE');
  expect(large.map((i) => i.row)).toEqual([2]);
  expect((out.staged[0] as CourseRow).room).toBeNull();
});
it('flags a repeated Class Nbr and a bad head count', async () => {
  const out = parsed(
    await run('schedule', [SCHEDULE_HEADER, lec('1'), lec('1'), lec('2', { 10: 'many' })]),
  );
  expect(codes(out.issues)).toEqual(expect.arrayContaining(['DUPLICATE_KEY', 'BAD_COUNT']));
});
it('numbers same-named sections without a Class Nbr instead of colliding', async () => {
  const header = SCHEDULE_HEADER.filter((h) => h !== 'Class Nbr');
  const row = (sec: string) => [
    'CS',
    '480',
    sec,
    'LEC',
    '',
    'TTh',
    '01:00 PM',
    '02:15 PM',
    'A 1',
    '30',
  ];
  const out = parsed(await run('schedule', [header, row('01'), row('01')]));
  expect((out.staged as CourseRow[]).map((r) => r.key)).toEqual([
    's|CS|480|LEC|01',
    's|CS|480|LEC|01|1',
  ]);
});
it('an instructor email must be on an allowed domain, whether given or matched', async () => {
  const header = [...SCHEDULE_HEADER, 'Email'];
  const a = await run('schedule', [header, [...lec('1', { 5: '' }), 'p@elsewhere.test']]);
  const b = await run('schedule', [SCHEDULE_HEADER, lec('2', { 5: '0099999' })]);
  for (const o of [a, b]) expect(codes(parsed(o).issues)).toContain('EMAIL_DOMAIN');
  const ok = await run('schedule', [header, [...lec('3', { 5: '' }), 'p@campus.test']]);
  expect((parsed(ok).staged[0] as CourseRow).instructorEmail).toBe('p@campus.test');
});
