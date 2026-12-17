import { columnIndex } from './xlsx';
import { fieldOf, fieldsFor } from './headers';
import type { Field } from './headers';
import type { ImportKind, Mapping } from './types';

export interface ColumnMap {
  readonly byField: ReadonlyMap<Field, number>;
  readonly byCol: ReadonlyMap<number, Field>;
}

export function columnLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** True when `field` is a field this kind of file can map a column to. */
export const isFieldOf = (kind: ImportKind, field: unknown): field is Field =>
  typeof field === 'string' && Object.hasOwn(fieldsFor(kind), field);

/**
 * Maps columns to fields: the admin's mapping (column letters) first, then the recognised
 * header names. A field is mapped once (the first column wins); other columns are ignored.
 */
// @rule R-IMP-001
export function buildColumns(
  kind: ImportKind,
  headers: readonly string[],
  override: Mapping,
): ColumnMap {
  const byField = new Map<Field, number>();
  const byCol = new Map<number, Field>();
  const claim = (col: number, field: Field | undefined) => {
    if (field === undefined || byField.has(field) || byCol.has(col)) return;
    byField.set(field, col);
    byCol.set(col, field);
  };
  for (const [letters, field] of Object.entries(override)) claim(columnIndex(letters), field);
  headers.forEach((h, col) => claim(col, fieldOf(kind, h)));
  return { byField, byCol };
}

/** Fields without which the file cannot be read at all (a blocking issue each). */
export function requiredFields(kind: ImportKind): readonly Field[] {
  if (kind === 'schedule')
    return ['subject', 'catalog', 'component', 'pattern', 'timeStart', 'timeEnd'];
  if (kind === 'enrollment') return ['subject', 'catalog', 'component', 'enrollment'];
  if (kind === 'hosts') return ['facultyId', 'email'];
  return ['displayName', 'email', 'classNbr'];
}
