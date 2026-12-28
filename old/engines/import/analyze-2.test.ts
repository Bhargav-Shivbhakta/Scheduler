import { expect, it } from 'vitest';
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
