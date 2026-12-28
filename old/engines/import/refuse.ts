import { normalize } from './headers';
import type { Field } from './headers';
import { IDENTIFIER_FIELDS, isVisaValue, scanColumn } from './refuse-cells';
import type { SheetRow } from './table';
import type { ImportKind } from './types';

/** Only the category is ever recorded or shown, never the header text or a value (T-41). */
export type RefusalCategory =
  'immigration' | 'student_id' | 'grades' | 'demographic' | 'academic_record' | 'student_level';

const IMMIGRATION_PARTS = [
  'visa',
  'immigra',
  'citizen',
  'residency',
  'nationalorigin',
  'countryofbirth',
  'birthcountry',
  'sevis',
  'workauthor',
  'workpermit',
  'nationality',
];
const IMMIGRATION_WORDS = new Set(['i20', 'opt', 'cpt', 'international', 'f1', 'j1', 'h1b']);
const STUDENT_ID = new Set([
  'id',
  'redid',
  'studentid',
  'sid',
  'studentnumber',
  'emplid',
  'campusid',
  'ssn',
  'socialsecuritynumber',
]);
const DEMOGRAPHIC = new Set([
  'dob',
  'dateofbirth',
  'birthdate',
  'birthday',
  'age',
  'gender',
  'sex',
  'ethnicity',
  'race',
  'disability',
  'accommodation',
  'accommodations',
]);
const ACADEMIC = new Set(['units', 'classlevel', 'level', 'major', 'standing', 'studentlevel']);
const STUDENT_LEVEL = new Set([
  'student',
  'studentname',
  'studentemail',
  'firstname',
  'lastname',
  'studentfirstname',
  'studentlastname',
]);

const isGpa = (w: string): boolean => w === 'gpa' || w.endsWith('gpa') || w.startsWith('gpa');

/** Student words, spelled out or abbreviated (T-64). */
const STUDENT_ABBREVIATIONS = new Set(['stu', 'stdnt', 'pupil', 'pupils']);
const isStudentWord = (w: string): boolean =>
  w.startsWith('student') || STUDENT_ABBREVIATIONS.has(w);

const NUMBER_WORDS = new Set(['no', 'nbr', 'num', 'nr']);

/**
 * Header words after normalising (T-61 (2)): camelCase split, possessives and punctuation
 * dropped, lowercased, and `#`, `no`, `nbr`, `num` all read as `number`.
 */
export const words = (header: string): string[] =>
  header
    .replace(/#/g, ' number ')
    .replace(/['\u2019]s\b/gi, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '')
    .map((w) => (NUMBER_WORDS.has(w) ? 'number' : w));

function isImmigration(header: string, n: string): boolean {
  return (
    IMMIGRATION_PARTS.some((p) => n.includes(p)) ||
    IMMIGRATION_WORDS.has(n) ||
    words(header).some((w) => IMMIGRATION_WORDS.has(w))
  );
}

const ID_WORDS = new Set(['id', 'ids', 'number', 'email']);
/** Words a roster header may combine with `student`: only the person's own name. */
const NAME_WORDS = new Set([
  'student',
  'students',
  'name',
  'full',
  'first',
  'last',
  'middle',
  'of',
  'the',
  'preferred',
  'legal',
]);
const ID_NAMES = new Set([
  'sdsuid',
  'redid',
  'emplid',
  'studentid',
  'studentnumber',
  'studentemail',
  'sid',
]);

/** Word-level families that a header may hold anywhere in its text (T-54 (3)). */
function familyOf(header: string, n: string): RefusalCategory | null {
  const w = words(header);
  const pair = (a: string, b: string) => w.some((x, i) => x === a && w[i + 1] === b);
  const studentWith = w.some(isStudentWord) && w.some((x) => ID_WORDS.has(x));
  if (studentWith || w.some((x) => ID_NAMES.has(x)) || pair('sdsu', 'id') || pair('red', 'id'))
    return 'student_id';
  if (w.includes('ssn') || n.includes('socialsecurity')) return 'student_id';
  if (w.some((x) => x.startsWith('grade')) || w.some(isGpa)) return 'grades';
  if (w.includes('dob') || w.some((x) => x.includes('birth'))) return 'demographic';
  return null;
}

/**
 * Schedule, enrollment and faculty files never mention students in a header. A roster may use
 * `student` only with name words ("Student Name", "Name of Student") (T-61 (2)).
 */
function studentWord(kind: ImportKind, header: string): RefusalCategory | null {
  const w = words(header);
  if (!w.some(isStudentWord)) return null;
  if (kind !== 'roster') return 'student_level';
  return w.includes('name') && w.every((x) => NAME_WORDS.has(x)) ? null : 'student_level';
}

/** The category that makes a header unacceptable for this kind of file, or null. */
// @rule R-PRV-004
export function refusedHeader(kind: ImportKind, header: string): RefusalCategory | null {
  const n = normalize(header);
  if (isImmigration(header, n)) return 'immigration';
  if (STUDENT_ID.has(n)) return 'student_id';
  const family = familyOf(header, n);
  if (family !== null) return family;
  if (DEMOGRAPHIC.has(n)) return 'demographic';
  if (kind === 'roster' && ACADEMIC.has(n)) return 'academic_record';
  if (kind !== 'roster' && STUDENT_LEVEL.has(n)) return 'student_level';
  return studentWord(kind, header);
}

export { isVisaValue };

/**
 * The refusal for a whole table: any banned header, or any cell of a non-identifier column
 * that looks like a visa or immigration status (R-PRV-004). One hit rejects the whole file.
 */
// @rule R-PRV-004
export function findRefusal(
  kind: ImportKind,
  headers: readonly string[],
  rows: readonly SheetRow[],
  mapped: ReadonlyMap<number, Field>,
): RefusalCategory | null {
  for (const h of headers) {
    const category = refusedHeader(kind, h);
    if (category !== null) return category;
  }
  for (let col = 0; col < headers.length; col++) {
    const field = mapped.get(col);
    const found = field === 'facultyId' ? null : scanColumn(rows, col);
    if (found !== null) return found;
    if (field !== undefined && IDENTIFIER_FIELDS.has(field)) continue;
    if (rows.some((r) => isVisaValue(r.cells[col] ?? ''))) return 'immigration';
  }
  return null;
}
