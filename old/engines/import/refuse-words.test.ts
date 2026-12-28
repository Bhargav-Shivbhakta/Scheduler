import { expect, it } from 'vitest';
import { findRefusal, refusedHeader } from './refuse';
import type { SheetRow } from './table';

const rows = (...cells: string[][]): SheetRow[] => cells.map((c, i) => ({ n: i + 2, cells: c }));
const column = (values: string[]): SheetRow[] => rows(...values.map((v) => ['x', v]));

it.each([
  'Student ID Number',
  'Student Number',
  'Student No.',
  'Student Email',
  'SDSU ID',
  'Red ID',
  'RedID',
  'EmplID',
  'Student_ID',
  'SSN',
  'Social Security Number',
])('[R-IMP-012] header %s is refused as a student identifier, for every file kind', (h) => {
  for (const kind of ['schedule', 'enrollment', 'roster', 'hosts'] as const)
    expect(refusedHeader(kind, h), `${kind}: ${h}`).toBe('student_id');
});

it.each(['Letter Grade', 'Midterm Grade', 'Final Grades', 'GPA', 'Cumulative GPA', 'Grade Points'])(
  '[R-IMP-012] header %s is refused as grades',
  (h) => {
    for (const kind of ['schedule', 'roster'] as const)
      expect(refusedHeader(kind, h)).toBe('grades');
  },
);

it.each(['DOB', 'Date of Birth (MM/DD/YYYY)', 'Birthdate', 'Birth Year', 'Place of Birth'])(
  '[R-IMP-012] header %s is refused as a birth date',
  (h) => {
    expect(refusedHeader('roster', h)).toBe('demographic');
  },
);

it('[R-IMP-012] ordinary headers that contain look-alike letters are not refused', () => {
  for (const h of [
    'Standard Meeting Pattern',
    'Upgrade Path Note',
    'Redirect',
    'Preferred Name',
    'Class Nbr',
    'Student Name',
  ])
    expect(refusedHeader('roster', h), h).toBeNull();
});

it('[R-IMP-012] more than 3 nine-digit cells in an unread column refuse the whole file', () => {
  const ids = ['1', '2', '3', '4'].map((d) => `12345678${d}`);
  expect(findRefusal('roster', ['Name', 'Notes'], column(ids), new Map())).toBe('student_id');
  expect(findRefusal('roster', ['Name', 'Notes'], column(ids.slice(0, 3)), new Map())).toBeNull();
  expect(
    findRefusal(
      'roster',
      ['Name', 'Notes'],
      column(['1', '2', '3', '4'].map((d) => `123-45-678${d}`)),
      new Map(),
    ),
  ).toBe('student_id');
});

it('[R-IMP-012] more than 3 birth dates in an unread column refuse the whole file', () => {
  const dob = ['04/17/2001', '1/2/1999', '2003-11-30', '12-25-2000'];
  expect(findRefusal('schedule', ['A', 'Notes'], column(dob), new Map())).toBe('demographic');
  expect(findRefusal('schedule', ['A', 'Notes'], column(dob.slice(0, 3)), new Map())).toBeNull();
});

it('[R-IMP-012] term dates and the faculty ID column are not mistaken for student data', () => {
  const years = ['01/19/2027', '2027-02-01', '05/14/2027', '2027-03-03'];
  expect(findRefusal('schedule', ['A', 'Notes'], column(years), new Map())).toBeNull();
  const faculty = ['1', '2', '3', '4'].map((d) => `12345678${d}`);
  expect(
    findRefusal('schedule', ['A', 'Faculty ID'], column(faculty), new Map([[1, 'facultyId']])),
  ).toBeNull();
});
