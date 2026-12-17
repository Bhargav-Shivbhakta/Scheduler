import { expect, it } from 'vitest';
import { findRefusal, refusedHeader, words } from './refuse';

it('[R-IMP-012] headers are normalised: camelCase split, possessives and punctuation dropped, # and no read as number', () => {
  expect(words("Student's ID")).toEqual(['student', 'id']);
  expect(words('StudentID')).toEqual(['student', 'id']);
  expect(words('SDSUId')).toEqual(['sdsu', 'id']);
  expect(words('Student #')).toEqual(['student', 'number']);
  expect(words('Student No.')).toEqual(['student', 'number']);
  expect(words('Student_Nbr')).toEqual(['student', 'number']);
  expect(words('Student Num')).toEqual(['student', 'number']);
});

it.each([
  "Student's ID",
  'StudentID',
  'studentId',
  'Student #',
  'Student#',
  'Student Num',
  'Student Nbr',
  'Student_No',
  'student-email',
  'Student E-mail Address',
  'Students ID',
  'studentnumber',
])('[R-IMP-012] roster header %s is refused as a student identifier', (h) => {
  expect(refusedHeader('roster', h)).not.toBeNull();
});

it.each([
  'Student Name',
  'Student Full Name',
  'Name of Student',
  "Student's Name",
  'StudentName',
  'Student First Name',
])('[R-IMP-012] roster header %s (student plus a name) is allowed', (h) => {
  expect(refusedHeader('roster', h)).toBeNull();
});

it.each(['Student Level', 'Student Status', 'Student Major', 'Student', 'Students Enrolled'])(
  '[R-IMP-012] roster header %s is refused: student with anything but a name',
  (h) => {
    expect(refusedHeader('roster', h)).not.toBeNull();
  },
);

it.each([
  'Student Name',
  'Student Count',
  'Name of Student',
  "Student's Name",
  'Students',
  'Student',
])('[R-IMP-012] schedule, enrollment and faculty header %s is refused: student at all', (h) => {
  for (const kind of ['schedule', 'enrollment', 'hosts'] as const)
    expect(refusedHeader(kind, h), `${kind}: ${h}`).not.toBeNull();
});

it('[R-IMP-012] ordinary headers with "no", "num" or "stud" inside other words are not refused', () => {
  for (const h of ['Class Nbr', 'Studio', 'Tot Enrl', 'No Events', 'Facil ID', 'Faculty ID'])
    expect(refusedHeader('schedule', h), h).toBeNull();
});

const rowsOf = (values: string[]) => values.map((v, i) => ({ n: i + 2, cells: ['x', v] }));
const ids = ['1', '2', '3', '4'].map((d) => `12345678${d}`);

it('[R-IMP-012] the cell scan covers mapped columns too, such as an ID column mapped as a class number', () => {
  const header = ['A', 'Class Nbr'];
  expect(findRefusal('schedule', header, rowsOf(ids), new Map([[1, 'classNbr']]))).toBe(
    'student_id',
  );
  expect(findRefusal('schedule', header, rowsOf(ids), new Map([[1, 'section']]))).toBe(
    'student_id',
  );
  expect(findRefusal('schedule', header, rowsOf(ids), new Map([[1, 'room']]))).toBe('student_id');
});
it('[R-IMP-012] the faculty ID column, where nine digits are expected, is the one column not scanned', () => {
  expect(
    findRefusal('hosts', ['A', 'Faculty ID'], rowsOf(ids), new Map([[1, 'facultyId']])),
  ).toBeNull();
});
it('[R-IMP-012] real class numbers and sections in mapped columns pass', () => {
  const vals = ['10001', '10002', '10003', '10004', '10005'];
  expect(
    findRefusal('schedule', ['A', 'Class Nbr'], rowsOf(vals), new Map([[1, 'classNbr']])),
  ).toBeNull();
});

it('[R-IMP-012] abbreviated student words are student words: Stu ID, Stdnt Nbr, Pupil ID', () => {
  for (const kind of ['schedule', 'enrollment', 'roster'] as const) {
    expect(refusedHeader(kind, 'Stu ID')).toBe('student_id');
    expect(refusedHeader(kind, 'Stdnt Nbr')).toBe('student_id');
    expect(refusedHeader(kind, 'Pupil ID')).toBe('student_id');
    expect(refusedHeader(kind, 'Pupil Email')).toBe('student_id');
  }
  expect(refusedHeader('schedule', 'Stu Count')).toBe('student_level');
  expect(refusedHeader('roster', 'Pupil Name')).toBe('student_level');
  expect(refusedHeader('roster', 'Stu')).toBe('student_level');
  expect(refusedHeader('schedule', 'Study Room')).toBeNull();
});
