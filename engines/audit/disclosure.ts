import { invalidInput, notSupportedYet } from './errors';
import { isId, requireId } from './paths';
import { copyOwn } from './sanitize';

/**
 * Who received the data (T-24): an organization member acting in their role, a worker viewing
 * their own records, or platform support acting as a school official under the data agreement.
 * Release 1 records no external disclosures; the university discloses outside the platform.
 * `trial_participant` is a tester's coordinator in a trial organization, who acts on the
 * tester's consent rather than as a school official (T2-018, L18-2).
 */
export const RECIPIENT_KINDS = [
  'school_official',
  'self',
  'contractor',
  'trial_participant',
] as const;
/** The legal basis, as a fixed code (never free text); each kind allows exactly one. */
export const DISCLOSURE_BASES = [
  'legitimate_educational_interest',
  'own_record',
  'contractor_school_official',
  'trial_consent',
] as const;
/** Why the data was read, as a fixed code; each maps to a written statement in the README. */
export const DISCLOSURE_PURPOSES = [
  'list',
  'inspection',
  'export',
  'support',
  'review',
  'timesheet_review',
  'staff_management',
] as const;

export type RecipientKind = (typeof RECIPIENT_KINDS)[number];
export type DisclosureBasis = (typeof DISCLOSURE_BASES)[number];
export type DisclosurePurpose = (typeof DISCLOSURE_PURPOSES)[number];

/** The one basis each recipient kind may use (R-PRV-027). */
export const BASIS_FOR_KIND: Readonly<Record<RecipientKind, DisclosureBasis>> = {
  school_official: 'legitimate_educational_interest',
  self: 'own_record',
  contractor: 'contractor_school_official',
  trial_participant: 'trial_consent',
};

export const MAX_SUBJECTS = 1000;
export const MAX_CATEGORIES = 1000;
const KEYS = new Set([
  'subjectIds',
  'recipient',
  'recipientKind',
  'basis',
  'purpose',
  'categories',
  'supportGrantId',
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
  /** The approved support-access grant (R-SEC-040); required for `contractor`, refused otherwise. */
  readonly supportGrantId?: string;
}

/** Checks a list of IDs (at most `max`, at least `min`) and drops repeats, keeping the first. */
export function cleanIdList(raw: unknown, what: string, min: number, max: number): string[] {
  const items = Array.isArray(raw) ? Array.from(raw as unknown[]) : [];
  const ok = Array.isArray(raw) && items.length >= min && items.length <= max && items.every(isId);
  if (!ok) throw invalidInput(`The ${what} must be a list of ${min} to ${max} valid IDs.`);
  return [...new Set(items as string[])];
}

function oneOf<T extends string>(list: readonly T[], value: unknown, what: string): T {
  if (typeof value !== 'string' || !(list as readonly string[]).includes(value))
    throw invalidInput(`The ${what} is not one of the accepted values.`);
  return value as T;
}

/**
 * The kind decides the basis, the grant and who the subjects may be (R-PRV-027). A well-formed
 * contractor disclosure is still refused until the support-access grant check (R-SEC-040) exists.
 */
function checkKind(d: Disclosure): void {
  const grant = d.supportGrantId !== undefined;
  if (BASIS_FOR_KIND[d.recipientKind] !== d.basis)
    throw invalidInput('That basis is not allowed for this kind of recipient.');
  if (grant !== (d.recipientKind === 'contractor'))
    throw invalidInput('Only contractor access carries a support grant, and it needs one.');
  if (d.recipientKind === 'self' && d.subjectIds.some((s) => s !== d.recipient))
    throw invalidInput('A person may view only their own records.');
  if (d.recipientKind === 'contractor')
    throw notSupportedYet('Contractor access is not available until support access is built.');
}

/** Validates a disclosure (fail closed): every field required, enums only, no other fields. */
// @rule R-PRV-025
// @rule R-PRV-027
export function cleanDisclosure(raw: unknown): Disclosure {
  const d = copyOwn(raw);
  if (d === undefined) throw invalidInput('The disclosure must be an object.');
  if (Object.keys(d).some((k) => !KEYS.has(k)))
    throw invalidInput('The disclosure has a field that is not accepted.');
  const base = {
    subjectIds: cleanIdList(d.subjectIds, 'subjects', 0, MAX_SUBJECTS),
    recipient: cleanIdList([d.recipient], 'recipient', 1, 1)[0] as string,
    recipientKind: oneOf(RECIPIENT_KINDS, d.recipientKind, 'recipient kind'),
    basis: oneOf(DISCLOSURE_BASES, d.basis, 'basis'),
    purpose: oneOf(DISCLOSURE_PURPOSES, d.purpose, 'purpose'),
    categories: cleanIdList(d.categories, 'categories', 1, MAX_CATEGORIES),
  };
  const grant =
    d.supportGrantId === undefined
      ? {}
      : { supportGrantId: requireId(d.supportGrantId, 'support grant') };
  const clean: Disclosure = { ...base, ...grant };
  checkKind(clean);
  return clean;
}
