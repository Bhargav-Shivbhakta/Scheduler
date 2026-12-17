import type { Field } from './headers';
import type { SheetRow } from './table';

const VISA_VALUE = [
  /^(?:f|j|m|h|l|o|e)[- ]?\d[a-c]?$/i,
  /^b[- ]?[12]$/i,
  /^(?:tn|opt|cpt|stem opt)$/i,
  /^[fj][- ]?[12] ?(?:visa|student|status)$/i,
  /visa|immigrat|asylum|green card|permanent resident/i,
];

/** Fields whose cells are never scanned for visa patterns (codes such as "M1" are sections). */
export const IDENTIFIER_FIELDS: ReadonlySet<Field> = new Set<Field>([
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

const NINE_DIGITS = /^\d{9}$/;
const SSN_SHAPE = /^\d{3}-\d{2}-\d{4}$/;
const DOB_SLASH = /^(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](19[3-9]\d|200\d|201[0-2])$/;
const DOB_ISO = /^(19[3-9]\d|200\d|201[0-2])-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
/** More than this many look-alike cells in one column rejects the file (T-54 (3)). */
const SCAN_LIMIT = 3;

const looksLikeStudentId = (v: string): boolean => NINE_DIGITS.test(v) || SSN_SHAPE.test(v);
const looksLikeBirthDate = (v: string): boolean => DOB_SLASH.test(v) || DOB_ISO.test(v);

/** A column the engine does not read that is full of student IDs or birth dates. */
export function scanColumn(
  rows: readonly SheetRow[],
  col: number,
): 'student_id' | 'demographic' | null {
  const cells = rows.map((r) => (r.cells[col] ?? '').trim());
  if (cells.filter(looksLikeStudentId).length > SCAN_LIMIT) return 'student_id';
  if (cells.filter(looksLikeBirthDate).length > SCAN_LIMIT) return 'demographic';
  return null;
}

export const isVisaValue = (value: string): boolean =>
  VISA_VALUE.some((re) => re.test(value.trim()));
