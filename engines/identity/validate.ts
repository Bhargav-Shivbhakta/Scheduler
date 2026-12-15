import { invalidInput } from './errors';
import { isId } from './paths';

export const MAX_ROWS = 200;
const EMAIL = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

/** A person row from a roster or a schedule: only these two fields are accepted. */
export interface PersonRow {
  readonly email: string;
  readonly displayName: string;
}

export interface CleanRow {
  readonly emailLower: string;
  readonly displayName: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanRow(raw: unknown, index: number): CleanRow {
  const where = `Row ${index + 1}`;
  if (!isPlainObject(raw)) throw invalidInput(`${where} is not a record.`);
  const extra = Object.keys(raw).filter((k) => k !== 'email' && k !== 'displayName');
  if (extra.length > 0) throw invalidInput(`${where} has a column that is not accepted.`);
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const name = typeof raw.displayName === 'string' ? raw.displayName.trim() : '';
  if (email.length > 254 || !EMAIL.test(email)) throw invalidInput(`${where} has no valid email.`);
  if (name.length < 1 || name.length > 120) throw invalidInput(`${where} has no valid name.`);
  return { emailLower: email, displayName: name };
}

/** Validates rows (1 to 200, known fields only) and drops repeated emails, keeping the first. */
// @rule R-SEC-014
export function cleanRows(rows: unknown): CleanRow[] {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_ROWS)
    throw invalidInput(`Send between 1 and ${MAX_ROWS} rows.`);
  const seen = new Map<string, CleanRow>();
  rows.forEach((raw, i) => {
    const row = cleanRow(raw, i);
    if (!seen.has(row.emailLower)) seen.set(row.emailLower, row);
  });
  return [...seen.values()];
}

export function requireId(value: unknown, what: string): string {
  if (!isId(value)) throw invalidInput(`The ${what} is not valid.`);
  return value;
}

export function cleanName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (name.length < 1 || name.length > 120)
    throw invalidInput('The name must be 1 to 120 characters.');
  return name;
}
