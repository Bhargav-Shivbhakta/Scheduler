import { recordInvalid } from './errors';
import type { MembershipDoc, UnitRole, WorkerAccess } from './types';

/** After access ends a person with no other open membership keeps their own records for 30 days (L14-4). */
export const RECORDS_ONLY_DAYS = 30;
const DAY_MS = 86_400_000;
/** A person's term list is bounded so a membership document stays small. */
export const MAX_ACCESS_TERMS = 24;

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function instantOf(value: unknown, what: string): string {
  const ok =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    new Date(value).toISOString() === value;
  if (!ok) throw recordInvalid(`membership ${what}`);
  return value;
}

/**
 * Reads a stored window and fails closed: a missing field, a bad instant, an end that is not
 * after the start or an unknown kind throws RECORD_INVALID (checklist 1, 24).
 */
// @rule R-ACC-030
export function parseWorkerAccess(raw: unknown): WorkerAccess {
  const a = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : undefined;
  if (a === undefined) throw recordInvalid('membership access window');
  const startsAt = instantOf(a['startsAt'], 'access start');
  const endsAt = instantOf(a['endsAt'], 'access end');
  const terms = a['termIds'];
  const kind = a['kind'];
  const setBy = a['setBy'];
  const notice = a['noticeSentFor'];
  const termsOk =
    Array.isArray(terms) &&
    terms.length <= MAX_ACCESS_TERMS &&
    terms.every((t) => typeof t === 'string' && ID.test(t));
  const ok =
    endsAt > startsAt &&
    termsOk &&
    (kind === 'term' || kind === 'temporary') &&
    (setBy === 'import' || setBy === 'coordinator') &&
    (notice === null ||
      (typeof notice === 'string' && instantOf(notice, 'notice marker') === notice));
  if (!ok) throw recordInvalid('membership access window');
  return { startsAt, endsAt, kind, termIds: terms as string[], setBy, noticeSentFor: notice };
}

export type AccessState = 'not_started' | 'open' | 'ended';

/** `startsAt` is inclusive and `endsAt` exclusive: access ends at the exact instant (R-ACC-034). */
export function accessState(access: WorkerAccess, nowMs: number): AccessState {
  if (nowMs < Date.parse(access.startsAt)) return 'not_started';
  return nowMs < Date.parse(access.endsAt) ? 'open' : 'ended';
}

/** The window of a membership that holds `worker`, or null when it does not (or it is unreadable). */
function windowOf(m: Pick<MembershipDoc, 'roles' | 'workerAccess'>): WorkerAccess | null {
  if (!m.roles.includes('worker')) return null;
  try {
    return parseWorkerAccess(m.workerAccess);
  } catch {
    return null;
  }
}

/**
 * The roles that count at `nowMs`: `worker` is present only inside its window, and a worker
 * role with no readable window never counts (fail closed). Other roles are untouched.
 */
// @rule R-ACC-034
export function effectiveRoles(
  m: Pick<MembershipDoc, 'roles' | 'active' | 'workerAccess'>,
  nowMs: number,
): UnitRole[] {
  if (!m.active) return [];
  if (!m.roles.includes('worker')) return [...m.roles];
  const access = windowOf(m);
  const open = access !== null && accessState(access, nowMs) === 'open';
  return open ? [...m.roles] : m.roles.filter((r) => r !== 'worker');
}

/** True when this membership's worker access ended less than 30 days ago (R-ACC-038). */
export function inRecordsWindow(
  m: Pick<MembershipDoc, 'roles' | 'workerAccess'>,
  nowMs: number,
): boolean {
  const access = windowOf(m);
  if (access === null) return false;
  const endsMs = Date.parse(access.endsAt);
  return nowMs >= endsMs && nowMs < endsMs + RECORDS_ONLY_DAYS * DAY_MS;
}

/** The person's records-only right: no open role anywhere, and a worker access that ended in the last 30 days. */
// @rule R-ACC-038
export function isRecordsOnly(
  memberships: readonly { readonly unitId?: string; readonly data: MembershipDoc }[],
  nowMs: number,
): boolean {
  const anyOpen = memberships.some((m) => effectiveRoles(m.data, nowMs).length > 0);
  if (anyOpen) return false;
  const ended = (m: MembershipDoc) => m.endReason === 'access_ended' || m.active;
  return memberships.some((m) => ended(m.data) && inRecordsWindow(m.data, nowMs));
}
