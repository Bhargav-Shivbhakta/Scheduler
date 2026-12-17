import { normalize } from './headers';
import type { Field } from './headers';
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

const words = (header: string): string[] =>
  header
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '');

function isImmigration(header: string, n: string): boolean {
  return (
    IMMIGRATION_PARTS.some((p) => n.includes(p)) ||
    IMMIGRATION_WORDS.has(n) ||
    words(header).some((w) => IMMIGRATION_WORDS.has(w))
  );
}

/** The category that makes a header unacceptable for this kind of file, or null. */
// @rule R-PRV-004
export function refusedHeader(kind: ImportKind, header: string): RefusalCategory | null {
  const n = normalize(header);
  if (isImmigration(header, n)) return 'immigration';
  if (STUDENT_ID.has(n)) return 'student_id';
  if (words(header).some(isGpa) || n === 'grade' || n === 'grades' || n === 'finalgrade')
    return 'grades';
  if (DEMOGRAPHIC.has(n)) return 'demographic';
  if (kind === 'roster' && ACADEMIC.has(n)) return 'academic_record';
  if (kind !== 'roster' && STUDENT_LEVEL.has(n)) return 'student_level';
  return null;
}

const VISA_VALUE = [
  /^(?:f|j|m|h|l|o|e)[- ]?\d[a-c]?$/i,
  /^b[- ]?[12]$/i,
  /^(?:tn|opt|cpt|stem opt)$/i,
  /^[fj][- ]?[12] ?(?:visa|student|status)$/i,
  /visa|immigrat|asylum|green card|permanent resident/i,
];

/** Fields whose cells are never scanned for visa patterns (codes such as "M1" are sections). */
const IDENTIFIER_FIELDS: ReadonlySet<Field> = new Set<Field>([
  'subject',
  'catalog',
  'classNbr',
  'section',
  'component',
  'room',
  'pattern',
  'timeStart',
  'timeEnd',
  'enrollment',
  'mode',
  'displayName',
  'email',
]);

export const isVisaValue = (value: string): boolean =>
  VISA_VALUE.some((re) => re.test(value.trim()));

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
    if (field !== undefined && IDENTIFIER_FIELDS.has(field)) continue;
    if (rows.some((r) => isVisaValue(r.cells[col] ?? ''))) return 'immigration';
  }
  return null;
}
