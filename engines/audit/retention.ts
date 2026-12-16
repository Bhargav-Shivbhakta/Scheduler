import { invalidInput } from './errors';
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

/** A stored record the retention job might delete. `createdAt` is an ISO-8601 UTC string. */
export interface PurgeCandidate {
  readonly id: string;
  readonly category: string;
  readonly createdAt: string;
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

function cleanCandidate(raw: unknown): PurgeCandidate {
  const c = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (!isId(c.id) || !isId(c.category)) throw invalidInput('A record to check is not valid.');
  return { id: c.id, category: c.category, createdAt: requireInstant(c.createdAt, 'record time') };
}

/**
 * Pure. Returns the IDs of records strictly older than their category's retention days at `now`.
 * Nothing is returned for a missing schedule or category (R-PRV-010), and no record younger than
 * (or exactly as old as) its schedule is ever returned (R-PRV-018). Invalid input throws, so a
 * bad call can never purge anything. Deleting is a later task.
 */
// @rule R-PRV-010
// @rule R-PRV-018
export function planPurge(
  orgPolicy: RetentionPolicy,
  now: Date,
  candidates: readonly PurgeCandidate[],
): string[] {
  if (!(now instanceof Date) || Number.isNaN(now.getTime()))
    throw invalidInput('The current time is not valid.');
  if (!Array.isArray(candidates) || candidates.length > MAX_CANDIDATES)
    throw invalidInput('The records to check are not valid.');
  const schedule = cleanSchedule(orgPolicy);
  const clean = candidates.map(cleanCandidate);
  const due = new Set<string>();
  for (const c of clean) {
    const days = schedule.get(c.category);
    if (days !== undefined && now.getTime() - Date.parse(c.createdAt) > days * DAY_MS)
      due.add(c.id);
  }
  return [...due];
}
