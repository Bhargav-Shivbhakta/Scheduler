import { recordInvalid } from './errors';
import type { EventRef } from './paths';
import { unitPathOf } from './paths';
import { SUBSTITUTION_TTL_MS } from './types';
import { asRecord, instantOf, isId, iso } from './validate';

export const SUBSTITUTION_STATUSES = ['pending', 'approved', 'declined', 'expired'] as const;
export type SubstitutionStatus = (typeof SUBSTITUTION_STATUSES)[number];

/** Fixed reasons for a coordinator's decision (never free text, checklist 17). */
export const SUBSTITUTION_REASONS = [
  'approve_covered',
  'decline_not_eligible',
  'decline_not_verified',
  'decline_other',
] as const;
export type SubstitutionReason = (typeof SUBSTITUTION_REASONS)[number];

/** Fixed reasons for reversing the "original was absent" outcome. */
export const AMEND_REASONS = ['original_present', 'recorded_in_error', 'other'] as const;
export type AmendReason = (typeof AMEND_REASONS)[number];

/**
 * `orgs/{o}/units/{u}/substitutions/{eventId}_{slotId}`: one walk-in substitute for one slot (P-59).
 * `idCheckAttested` is the only trace of the host's in-person ID check: no RedID, ID type or
 * number exists anywhere (R-CHK-037). The refusal reason of a walk-in who failed eligibility is
 * never stored here (R-CHK-043).
 */
export interface SubstitutionDoc {
  readonly eventId: string;
  readonly slotPath: string;
  readonly unitId: string;
  readonly absentPersonId: string;
  readonly walkInPersonId: string;
  readonly requestedBy: string;
  readonly idCheckAttested: true;
  readonly status: SubstitutionStatus;
  readonly requestedAt: string;
  readonly expiresAt: string;
  readonly decidedAt: string | null;
  readonly decidedBy: string | null;
  readonly reasonCode: SubstitutionReason | null;
  readonly originalAbsent: boolean | null;
  /** Set once when the coordinator reverses an "original was absent" outcome (R-CHK-049). */
  readonly amendedAt?: string;
  readonly amendedBy?: string;
  readonly amendReason?: AmendReason;
  readonly updatedAt: string;
  readonly updatedBy: 'system';
}

export const substitutionIdOf = (eventId: string, slotId: string): string => `${eventId}_${slotId}`;
export const substitutionPathOf = (r: Pick<EventRef, 'orgId' | 'unitId'>, id: string): string =>
  `${unitPathOf(r)}/substitutions/${id}`;
/** One pending substitution per walk-in: this lock document names it (server-only). */
export const walkInLockPathOf = (r: Pick<EventRef, 'orgId' | 'unitId'>, personId: string): string =>
  `${unitPathOf(r)}/substitutionLocks/${personId}`;
export const searchCountPathOf = (r: EventRef, hostId: string): string =>
  `${unitPathOf(r)}/walkInSearches/${r.eventId}_${hostId}`;

const optionalField = (
  d: Record<string, unknown>,
  k: string,
  ok: (x: unknown) => boolean,
): boolean => !Object.hasOwn(d, k) || ok(d[k]);
const nullable = (v: unknown, ok: (x: unknown) => boolean): boolean => v === null || ok(v);

/** The stored substitution, validated field by field; anything odd fails closed. */
export function parseSubstitution(raw: unknown): SubstitutionDoc {
  const d = asRecord(raw);
  const ok =
    d !== undefined &&
    isId(d['eventId']) &&
    typeof d['slotPath'] === 'string' &&
    isId(d['unitId']) &&
    isId(d['absentPersonId']) &&
    isId(d['walkInPersonId']) &&
    isId(d['requestedBy']) &&
    d['idCheckAttested'] === true &&
    SUBSTITUTION_STATUSES.includes(d['status'] as SubstitutionStatus) &&
    instantOf(d['requestedAt']) !== undefined &&
    instantOf(d['expiresAt']) !== undefined &&
    nullable(d['decidedAt'], (x) => instantOf(x) !== undefined) &&
    nullable(d['decidedBy'], isId) &&
    nullable(d['reasonCode'], (x) => SUBSTITUTION_REASONS.includes(x as SubstitutionReason)) &&
    nullable(d['originalAbsent'], (x) => typeof x === 'boolean') &&
    optionalField(d, 'amendedAt', (x) => instantOf(x) !== undefined) &&
    optionalField(d, 'amendedBy', isId) &&
    optionalField(d, 'amendReason', (x) => AMEND_REASONS.includes(x as AmendReason)) &&
    instantOf(d['updatedAt']) !== undefined;
  if (!ok) throw recordInvalid('substitution');
  return raw as SubstitutionDoc;
}

/** A new pending request: the host attested to the ID check, decided by nobody yet (P-59). */
export function newSubstitution(
  at: { readonly ref: EventRef; readonly slotPath: string; readonly now: number },
  who: {
    readonly requestedBy: string;
    readonly absentPersonId: string;
    readonly walkInPersonId: string;
  },
): SubstitutionDoc {
  const stamp = iso(at.now);
  return {
    eventId: at.ref.eventId,
    slotPath: at.slotPath,
    unitId: at.ref.unitId,
    ...who,
    idCheckAttested: true,
    status: 'pending',
    requestedAt: stamp,
    expiresAt: iso(at.now + SUBSTITUTION_TTL_MS),
    decidedAt: null,
    decidedBy: null,
    reasonCode: null,
    originalAbsent: null,
    updatedAt: stamp,
    updatedBy: 'system',
  };
}
