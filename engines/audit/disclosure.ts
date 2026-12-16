import { invalidInput } from './errors';
import { isId } from './paths';

/** Who received the data: someone inside the organization's duty, or an outside party. */
export const RECIPIENT_KINDS = ['school_official', 'external'] as const;
/** The legal basis for the disclosure, as a fixed code (never free text). */
export const DISCLOSURE_BASES = [
  'school_official_duty',
  'eligible_student_request',
  'consent',
  'legal_process',
  'health_safety_emergency',
] as const;
/** Why the data was read, as a fixed code (never free text). */
export const DISCLOSURE_PURPOSES = ['list', 'inspection', 'export', 'support', 'review'] as const;

export type RecipientKind = (typeof RECIPIENT_KINDS)[number];
export type DisclosureBasis = (typeof DISCLOSURE_BASES)[number];
export type DisclosurePurpose = (typeof DISCLOSURE_PURPOSES)[number];

export const MAX_SUBJECTS = 1000;
export const MAX_CATEGORIES = 50;
const KEYS = new Set([
  'subjectIds',
  'recipient',
  'recipientKind',
  'basis',
  'purpose',
  'categories',
]);

/** A structured disclosure record: what a read-audit entry says (R-PRV-025). */
export interface Disclosure {
  /** Person IDs whose records were read. */
  readonly subjectIds: readonly string[];
  /** Person ID of whoever received the data. */
  readonly recipient: string;
  readonly recipientKind: RecipientKind;
  readonly basis: DisclosureBasis;
  readonly purpose: DisclosurePurpose;
  /** Retention categories of the records read; the entry is kept at least as long as they are (R-PRV-026). */
  readonly categories: readonly string[];
}

/** Checks a list of IDs (at most `max`, at least `min`) and drops repeats, keeping the first. */
export function cleanIdList(raw: unknown, what: string, min: number, max: number): string[] {
  const ok = Array.isArray(raw) && raw.length >= min && raw.length <= max && raw.every(isId);
  if (!ok) throw invalidInput(`The ${what} must be a list of ${min} to ${max} valid IDs.`);
  return [...new Set(raw as string[])];
}

function oneOf<T extends string>(list: readonly T[], value: unknown, what: string): T {
  if (typeof value !== 'string' || !(list as readonly string[]).includes(value))
    throw invalidInput(`The ${what} is not one of the accepted values.`);
  return value as T;
}

// @rule R-PRV-025
/** Validates a disclosure (fail closed): every field required, enums only, no other fields. */
export function cleanDisclosure(raw: unknown): Disclosure {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw invalidInput('The disclosure must be an object.');
  const d = raw as Record<string, unknown>;
  if (Object.keys(d).some((k) => !KEYS.has(k)))
    throw invalidInput('The disclosure has a field that is not accepted.');
  return {
    subjectIds: cleanIdList(d.subjectIds, 'subjects', 0, MAX_SUBJECTS),
    recipient: cleanIdList([d.recipient], 'recipient', 1, 1)[0] as string,
    recipientKind: oneOf(RECIPIENT_KINDS, d.recipientKind, 'recipient kind'),
    basis: oneOf(DISCLOSURE_BASES, d.basis, 'basis'),
    purpose: oneOf(DISCLOSURE_PURPOSES, d.purpose, 'purpose'),
    categories: cleanIdList(d.categories, 'categories', 1, MAX_CATEGORIES),
  };
}
