import { invalidInput } from './errors';
import { cleanIdList, MAX_CATEGORIES, MAX_SUBJECTS } from './disclosure';
import { isId, requireInstant } from './paths';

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
 * are the people it concerns.
 */
export interface PurgeCandidate {
  readonly id: string;
  readonly category: string;
  readonly createdAt: string;
  readonly categories?: readonly string[];
  readonly subjectIds?: readonly string[];
}

/**
 * A legal hold. It holds every record of its `category` (the record's own or one it describes),
 * of its `subjectId`, or, when both are given, only records matching both. A hold with neither
 * is refused.
 */
export interface LegalHold {
  readonly holdId: string;
  readonly category?: string;
  readonly subjectId?: string;
}

function cleanSchedule(policy: unknown): ReadonlyMap<string, number> {
  if (typeof policy !== 'object' || policy === null) throw invalidInput('The policy is not valid.');
  const days = (policy as RetentionPolicy).retentionDays;
  if (days === undefined) return new Map();
  if (typeof days !== 'object' || days === null || Array.isArray(days))
    throw invalidInput('The retention schedule is not valid.');
  const out = new Map<string, number>();
  for (const [category, value] of Object.entries(days)) {
    const ok = Number.isInteger(value) && value >= 1 && value <= MAX_RETENTION_DAYS;
    if (!isId(category) || !ok) throw invalidInput('The retention schedule is not valid.');
    out.set(category, value);
  }
  return out;
}

type CleanCandidate = Required<PurgeCandidate>;

function cleanCandidate(raw: unknown): CleanCandidate {
  const c = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (!isId(c.id) || !isId(c.category)) throw invalidInput('A record to check is not valid.');
  return {
    id: c.id,
    category: c.category,
    createdAt: requireInstant(c.createdAt, 'record time'),
    categories: cleanOptionalIds(c.categories, 'categories', MAX_CATEGORIES),
    subjectIds: cleanOptionalIds(c.subjectIds, 'subjects', MAX_SUBJECTS),
  };
}

function cleanOptionalIds(raw: unknown, what: string, max: number): readonly string[] {
  return raw === undefined ? [] : cleanIdList(raw, what, 0, max);
}

function cleanHold(raw: unknown): LegalHold {
  const h = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const none = h.category === undefined && h.subjectId === undefined;
  const bad = (v: unknown) => v !== undefined && !isId(v);
  if (!isId(h.holdId) || none || bad(h.category) || bad(h.subjectId))
    throw invalidInput('A legal hold is not valid.');
  return h as unknown as LegalHold;
}

function isHeld(c: CleanCandidate, holds: readonly LegalHold[]): boolean {
  const cats = [c.category, ...c.categories];
  return holds.some(
    (h) =>
      (h.category === undefined || cats.includes(h.category)) &&
      (h.subjectId === undefined || c.subjectIds.includes(h.subjectId)),
  );
}

/** The longest period among the record's own category and the categories it describes. */
function keepDays(c: CleanCandidate, schedule: ReadonlyMap<string, number>): number | undefined {
  const periods = [c.category, ...c.categories].map((x) => schedule.get(x));
  return periods.includes(undefined) ? undefined : Math.max(...(periods as number[]));
}

/**
 * Pure. Returns the IDs of records strictly older than their keep period at `now`.
 * - The keep period is the longest period among the record's own category and the categories it
 *   describes (R-PRV-026); if any of them has no schedule the record is kept (R-PRV-010).
 * - A record under a legal hold is never selected (R-PRV-026).
 * - No record younger than (or exactly as old as) its period is selected (R-PRV-018).
 * Invalid input throws, so a bad call can never purge anything. Deleting is a later task.
 */
// @rule R-PRV-010
// @rule R-PRV-018
// @rule R-PRV-026
export function planPurge(
  orgPolicy: RetentionPolicy,
  now: Date,
  candidates: readonly PurgeCandidate[],
  holds: readonly LegalHold[],
): string[] {
  if (!(now instanceof Date) || Number.isNaN(now.getTime()))
    throw invalidInput('The current time is not valid.');
  if (!Array.isArray(candidates) || candidates.length > MAX_CANDIDATES)
    throw invalidInput('The records to check are not valid.');
  if (!Array.isArray(holds)) throw invalidInput('The legal holds are not valid.');
  const schedule = cleanSchedule(orgPolicy);
  const held = holds.map(cleanHold);
  const due = new Set<string>();
  for (const c of candidates.map(cleanCandidate)) {
    const days = keepDays(c, schedule);
    const old = days !== undefined && now.getTime() - Date.parse(c.createdAt) > days * DAY_MS;
    if (old && !isHeld(c, held)) due.add(c.id);
  }
  return [...due];
}
