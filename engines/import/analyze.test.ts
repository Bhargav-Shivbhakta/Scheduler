import { describe, expect, it } from 'vitest';
import { csvOf, ROSTER_HEADER, SCHEDULE_HEADER, sched } from './fixtures.fakes';
import { ImportError } from './errors';
import { MAX_ISSUES } from './limits';
import { analyzeBytes } from './run-analysis';
import type { Outcome } from './run-analysis';
import { FakeDirectory } from './testing.fakes';
import type { CourseRow, Issue, RosterPerson } from './types';

const domains = ['campus.test'];
const dir = new FakeDirectory();
dir.map.set('0012345', 'prof.one@campus.test');
dir.map.set('0099999', 'someone@elsewhere.test');
const run = (
  kind: 'schedule' | 'enrollment' | 'roster',
  rows: readonly (readonly string[])[],
  mapping = {},
) => analyzeBytes(kind, csvOf(rows), mapping, { orgId: 'o1', domains, directory: dir });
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

describe('schedule checks', () => {
  it('reads a clean schedule with no issue that needs action', async () => {
    const out = parsed(await run('schedule', [SCHEDULE_HEADER, lec('1001')]));
    expect(out.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    const row = out.staged[0] as CourseRow;
    expect(row.instructorEmail).toBe('prof.one@campus.test');
    expect(row.meetings).toHaveLength(2);
    expect(row.noEvents).toBe(false);
  });
  it('[R-IMP-010] reads the faculty ID as text and maps it to an email', async () => {
    const d = new FakeDirectory();
    d.map.set('0012345', 'prof.one@campus.test');
    await analyzeBytes(
      'schedule',
      csvOf([SCHEDULE_HEADER, lec('1001')]),
      {},
      { orgId: 'o1', domains, directory: d },
    );
    expect(d.asked).toEqual([['0012345']]);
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
  it('keeps the instructor name when only a name is given', async () => {
    const header = [...SCHEDULE_HEADER.filter((h) => h !== 'Faculty ID'), 'Instructor'];
    const row = ['CS', '1', '5', '01', 'LEC', 'MW', '09:00 AM', '10:00 AM', 'A', '3', 'Dr Test'];
    const out = parsed(await run('schedule', [header, row]));
    expect((out.staged[0] as CourseRow).instructorName).toBe('Dr Test');
    expect(codes(out.issues)).toContain('INSTRUCTOR_UNMATCHED');
    expect(codes(out.issues)).not.toContain('NO_INSTRUCTOR');
  });
  it('refuses a file with too many problems', async () => {
    const bad = Array.from({ length: MAX_ISSUES + 5 }, (_, i) => lec(String(i), { 7: 'x' }));
    await expect(run('schedule', [SCHEDULE_HEADER, ...bad])).rejects.toBeInstanceOf(ImportError);
  });
  it('an ONLINE lecture with no size given is not a large one', async () => {
    const out = parsed(await run('schedule', [SCHEDULE_HEADER, lec('1', { 9: 'ONLINE', 10: '' })]));
    expect(codes(out.issues)).not.toContain('LARGE_ONLINE');
  });
  it('[R-IMP-001] a mapping from the admin reads a column the header did not name', async () => {
    const header = SCHEDULE_HEADER.map((h) => (h === 'Facil ID' ? 'Where' : h));
    const out = parsed(await run('schedule', [header, lec('1')], { J: 'room' }));
    expect((out.staged[0] as CourseRow).room).toBe('GMCS 333');
  });
  it('an enrollment file needs only the counts', async () => {
    const out = parsed(
      await run('enrollment', [
        ['Subject', 'Catalog', 'Component', 'Class Nbr', 'Section', 'Tot Enrl'],
        ['CS', '160', 'LEC', '1001', '01', '41'],
      ]),
    );
    expect(out.issues.filter((i) => i.severity !== 'info')).toEqual([]);
    expect((out.staged[0] as CourseRow).enrollment).toBe(41);
  });
});

describe('roster checks', () => {
  const p = (name: string, email: string, extra: string[] = ['', '', '', '', '']) => [
    name,
    email,
    ...extra,
  ];
  it('[R-IMP-013] reads name, email and sections, grouping rows of one person', async () => {
    const out = parsed(
      await run('roster', [
        ROSTER_HEADER,
        p('Test One', 'one@campus.test', ['1001', '01', 'MW', '09:00 AM', '10:00 AM']),
        p('Test One', 'ONE@campus.test', ['1002', '01', 'TTh', '01:00 PM', '02:00 PM']),
        p('Test Two', 'two@campus.test'),
      ]),
    );
    const people = out.staged as RosterPerson[];
    expect(people).toHaveLength(2);
    expect(people[0]?.sections.map((s) => s.classNbr)).toEqual(['1001', '1002']);
    expect(people[1]?.sections).toEqual([]);
    expect(out.issues.filter((i) => i.severity !== 'info')).toEqual([]);
  });
  it('blocks a bad email, a foreign domain, a missing name, a bad time and too many sections', async () => {
    const many = Array.from({ length: 13 }, (_, i) =>
      p('Test Nine', 'nine@campus.test', [String(2000 + i), '', 'M', '08:00 AM', '09:00 AM']),
    );
    const out = parsed(
      await run('roster', [
        ROSTER_HEADER,
        p('A', 'nope'),
        p('B', 'b@elsewhere.test'),
        p('', 'c@campus.test'),
        p('D', 'd@campus.test', ['1', '', 'M', 'late', '']),
        ...many,
      ]),
    );
    expect(codes(out.issues)).toEqual(
      expect.arrayContaining([
        'BAD_EMAIL',
        'EMAIL_DOMAIN',
        'BAD_NAME',
        'BAD_TIME',
        'TOO_MANY_SECTIONS',
      ]),
    );
    expect(out.issues.every((i) => i.fixes[0] === 'skip_row' || i.severity === 'info')).toBe(true);
    expect(out.issues.filter((i) => i.code === 'TOO_MANY_SECTIONS')).toHaveLength(1);
  });
  it('a second bad row for the same person does not repeat the issue', async () => {
    const out = parsed(
      await run('roster', [
        ROSTER_HEADER,
        p('A', 'a@campus.test', ['1', '', 'M', 'x', '']),
        p('A', 'a@campus.test', ['2', '', 'M', 'y', '']),
      ]),
    );
    expect(out.issues.filter((i) => i.code === 'BAD_TIME')).toHaveLength(1);
  });
  it('a section listed twice for one person is kept once', async () => {
    const row = p('Test One', 'one@campus.test', ['1001', '01', 'MW', '09:00 AM', '10:00 AM']);
    const out = parsed(await run('roster', [ROSTER_HEADER, row, row]));
    expect((out.staged[0] as RosterPerson).sections).toHaveLength(1);
  });
  it('refuses a roster with too many problems', async () => {
    const bad = Array.from({ length: MAX_ISSUES + 5 }, (_, i) => p(`N${i}`, `bad${i}`));
    await expect(run('roster', [ROSTER_HEADER, ...bad])).rejects.toBeInstanceOf(ImportError);
  });
  it('[R-IMP-012] a roster keeps no student column: only name, email and sections reach staging', async () => {
    const out = parsed(
      await run('roster', [
        [...ROSTER_HEADER, 'Hobby'],
        [...p('A', 'a@campus.test'), 'chess'],
      ]),
    );
    expect(Object.keys(out.staged[0] as object).sort()).toEqual([
      'displayName',
      'emailLower',
      'n',
      'sections',
      'skipped',
    ]);
  });
  it('a banned header or value rejects the file whole and names only the category', async () => {
    expect(
      await run('roster', [
        [...ROSTER_HEADER, 'RedID'],
        [...p('A', 'a@campus.test'), '123'],
      ]),
    ).toEqual({ refused: 'student_id' });
    expect(
      await run('roster', [
        [...ROSTER_HEADER, 'Status'],
        [...p('A', 'a@campus.test'), 'F-1'],
      ]),
    ).toEqual({ refused: 'immigration' });
  });
});
