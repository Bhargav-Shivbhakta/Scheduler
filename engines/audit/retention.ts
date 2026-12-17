import { invalidInput } from './errors';
import { cleanIdList, MAX_CATEGORIES, MAX_SUBJECTS } from './disclosure';
import { isId, requireFullPath, requireInstant } from './paths';
import { copyOwn } from './sanitize';

/** The retention category of the audit log itself (and of disclosure entries). */
export const AUDIT_CATEGORY = 'audit';
const AUDIT_PATH = /^orgs\/[^/]+\/audit\/[^/]+$/;
const DAY_MS = 86_400_000;
export const MAX_RETENTION_DAYS = 36_500;
export const MAX_CANDIDATES = 100_000;

/**
 * An organization's retention schedule: whole days to keep each category of record. There is
 * no default (R-PRV-010): a category with no entry, or a policy with no schedule, is kept.
 */
export interface RetentionPolicy {
  readonly retentionDays?: Readonly<Record<string, number>>;
}

/**
 * A stored record the retention job might delete. `createdAt` is an ISO-8601 UTC string.
 * `categories` are the retention categories of the records it DESCRIBES, copied from the
 * `categories` an audit or disclosure entry declares when it is written (T-23); `subjectIds`
 * are the people it concerns. An entry stored at `orgs/{o}/audit/{id}` (whatever its category) that declares no `categories`
 * is always kept (R-PRV-028).
 */
export interface PurgeCandidate {
  /** Full path of the stored record, e.g. `orgs/o1/audit/a1`. */
  readonly path: string;
  readonly category: string;
  readonly createdAt: string;
  readonly categories?: readonly string[];
  readonly subjectIds?: readonly string[];
}

/**
 * A legal hold. It holds every record of its `category` (the record's own or one it describes),
 * of its `subjectId` (plus every audit entry that names no subjects), or, when both are given, only records matching both. A hold with neither
 * is refused.
 */
export interface LegalHold {
  readonly holdId: string;
  readonly category?: string;
  readonly subjectId?: string;
  /** Narrows a hold to one unit. Audit records carry no unit, so Audit does not narrow by it (it holds more, never less). */
  readonly unitId?: string;
}

function cleanSchedule(policy: unknown): ReadonlyMap<string, number> {
  const copy = copyOwn(policy);
  if (copy === undefined) throw invalidInput('The policy is not valid.');
  if (copy.retentionDays === undefined) return new Map();
  const days = copyOwn(copy.retentionDays);
  if (days === undefined) throw invalidInput('The retention schedule is not valid.');
  const out = new Map<string, number>();
  for (const [category, value] of Object.entries(days)) {
    const ok =
      Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_RETENTION_DAYS;
    if (!isId(category) || !ok) throw invalidInput('The retention schedule is not valid.');
    out.set(category, value as number);
  }
  return out;
}

type CleanCandidate = Required<PurgeCandidate>;

function cleanCandidate(raw: unknown): CleanCandidate {
  const c = copyOwn(raw) ?? {};
  if (!isId(c.category)) throw invalidInput('A record to check is not valid.');
  return {
    path: requireFullPath(c.path, 'record path'),
    category: c.category,
    createdAt: requireInstant(c.createdAt, 'record time'),
    categories: cleanOptionalIds(c.categories, 'categories', MAX_CATEGORIES),
    subjectIds: cleanOptionalIds(c.subjectIds, 'subjects', MAX_SUBJECTS),
  };
}

function cleanOptionalIds(raw: unknown, what: string, max: number): readonly string[] {
  return raw === undefined ? [] : cleanIdList(raw, what, 0, max);
}

/**
 * Parses one legal hold, failing closed: an unknown shape, a bad ID or a hold that names nothing
 * is refused. Only the known fields are kept (T-62).
 */
export function cleanHold(raw: unknown): LegalHold {
  const h = copyOwn(raw) ?? {};
  const none = h.category === undefined && h.subjectId === undefined && h.unitId === undefined;
  const bad = (v: unknown) => v !== undefined && !isId(v);
  if (!isId(h.holdId) || none || bad(h.category) || bad(h.subjectId) || bad(h.unitId))
    throw invalidInput('A legal hold is not valid.');
  const { holdId, category, subjectId, unitId } = h as unknown as LegalHold;
  return {
    holdId,
    ...(category !== undefined ? { category } : {}),
    ...(subjectId !== undefined ? { subjectId } : {}),
    ...(unitId !== undefined ? { unitId } : {}),
  };
}

/**
 * A subject hold covers records that list the subject, and every audit entry that lists no
 * subjects at all (unit- or import-wide entries), because those may concern the subject.
 */
/** An audit entry is known by where it is stored, whatever category it carries (T-25). */
function isAuditEntry(c: CleanCandidate): boolean {
  return AUDIT_PATH.test(c.path);
}

function namesOrMayName(c: CleanCandidate, subjectId: string): boolean {
  return c.subjectIds.includes(subjectId) || (isAuditEntry(c) && c.subjectIds.length === 0);
}

function isHeld(c: CleanCandidate, holds: readonly LegalHold[]): boolean {
  const cats = [c.category, ...c.categories];
  return holds.some(
    (h) =>
      (h.category === undefined || cats.includes(h.category)) &&
      (h.subjectId === undefined || namesOrMayName(c, h.subjectId)),
  );
}

/** The longest period among the record's own category and the categories it describes. */
function keepDays(c: CleanCandidate, schedule: ReadonlyMap<string, number>): number | undefined {
  const periods = [c.category, ...c.categories].map((x) => schedule.get(x));
  return periods.includes(undefined) ? undefined : Math.max(...(periods as number[]));
}

/** An audit entry that declares no categories is kept: it says what it describes only by them. */
function declaresNone(c: CleanCandidate): boolean {
  return isAuditEntry(c) && c.categories.length === 0;
}

function dueOnes(
  candidates: readonly CleanCandidate[],
  schedule: ReadonlyMap<string, number>,
  held: readonly LegalHold[],
  nowMs: number,
): string[] {
  const due: string[] = [];
  for (const c of candidates) {
    const days = keepDays(c, schedule);
    const old = days !== undefined && nowMs - Date.parse(c.createdAt) > days * DAY_MS;
    if (old && !declaresNone(c) && !isHeld(c, held)) due.push(c.path);
  }
  return due;
}

/**
 * Pure. Returns the full paths of records strictly older than their keep period at `now`.
 * - The keep period is the longest period among the record's own category and the categories it
 *   describes (R-PRV-026); if any of them has no schedule the record is kept (R-PRV-010).
 * - A record under a legal hold is never selected (R-PRV-026).
 * - An audit entry that declares no categories is never selected (R-PRV-028).
 * - No record younger than (or exactly as old as) its period is selected (R-PRV-018).
 * Invalid input, including two candidates with the same path, throws, so a bad call can never
 * purge anything. Deleting is a later task.
 */
// @rule R-PRV-010
// @rule R-PRV-018
// @rule R-PRV-026
// @rule R-PRV-028
export function planPurge(
  orgPolicy: RetentionPolicy,
  now: Date,
  candidates: readonly PurgeCandidate[],
  holds: readonly LegalHold[],
): string[] {
  const nowMs = now instanceof Date ? now.getTime() : Number.NaN;
  if (Number.isNaN(nowMs)) throw invalidInput('The current time is not valid.');
  if (!Array.isArray(candidates) || candidates.length > MAX_CANDIDATES)
    throw invalidInput('The records to check are not valid.');
  if (!Array.isArray(holds)) throw invalidInput('The legal holds are not valid.');
  const schedule = cleanSchedule(orgPolicy);
  const held = holds.map(cleanHold);
  const clean = candidates.map(cleanCandidate);
  if (new Set(clean.map((c) => c.path)).size !== clean.length)
    throw invalidInput('Two records to check have the same path.');
  return dueOnes(clean, schedule, held, nowMs);
}
