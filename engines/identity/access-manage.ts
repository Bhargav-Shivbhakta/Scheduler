import { invalidInput } from './errors';
import {
  END_EARLY_REASONS,
  EXTEND_REASONS,
  SEVEN_DAYS_MS,
  exactInput,
  loadTarget,
  requireManage,
  requireReason,
} from './access-guard';
import type { Target } from './access-guard';
import {
  endExclusive,
  lastDayOf,
  orgZone,
  afterTerm,
  outOfRange,
  requireDate,
  todayIn,
} from './access-time';
import { termEndOf } from './access-temp';
import type { TermLimit } from './access-temp';
import { addDays } from './access-time';
import type { IdentityDeps } from './ports';
import type { Ctx, WorkerAccess, Written } from './types';

export interface AccessChanged {
  readonly membershipPath: string;
  readonly personId: string;
  readonly version: number;
  readonly startsAt: string;
  readonly endsAt: string;
  /** True when less than 7 days remain, so the 7-day notice must be queued in this same transaction. */
  readonly noticeNow: boolean;
  /** Early end: shifts that start at or after this instant are released now. */
  readonly releaseFrom: string | null;
}

interface Change {
  readonly action: string;
  readonly reason: string;
  readonly next: WorkerAccess;
  readonly active: boolean;
  readonly releaseFrom: string | null;
  readonly roles?: Target['current']['roles'];
}

/** Within 7 days of the end: the notice goes out at once and the marker is set to this end (R-NOT-050). */
export function withMarker(
  next: WorkerAccess,
  nowMs: number,
): { access: WorkerAccess; noticeNow: boolean } {
  const near = Date.parse(next.endsAt) - nowMs <= SEVEN_DAYS_MS;
  return near
    ? { access: { ...next, noticeSentFor: next.endsAt }, noticeNow: true }
    : { access: { ...next, noticeSentFor: null }, noticeNow: false };
}

export function apply(ctx: Ctx, t: Target, c: Change, deps: IdentityDeps): Written<AccessChanged> {
  const nowMs = deps.now().getTime();
  const { access, noticeNow } = withMarker(c.next, nowMs);
  const at = deps.now().toISOString();
  const version = (t.current.version ?? 0) + 1;
  const { endReason: _gone, ...rest } = t.current;
  void _gone;
  const roles = c.roles ?? t.current.roles;
  deps.tx.set(t.path, {
    ...rest,
    roles,
    active: c.active,
    workerAccess: access,
    version,
    updatedAt: at,
    updatedBy: ctx.pid,
  });
  const audit = {
    actorId: ctx.pid,
    action: c.action,
    target: t.path,
    before: { startsAt: t.access.startsAt, endsAt: t.access.endsAt },
    after: { startsAt: access.startsAt, endsAt: access.endsAt, reason: c.reason },
    at,
  };
  const value: AccessChanged = {
    membershipPath: t.path,
    personId: t.pid,
    version,
    startsAt: access.startsAt,
    endsAt: access.endsAt,
    noticeNow,
    releaseFrom: c.releaseFrom,
  };
  return { value, audit: [audit], events: [] };
}

/** Regular workers may be extended into the department's grace days (T-61); temporary workers only to the term's last day (P-68). */
const GRACE_DAYS = 60;

/** Today (org zone) and the latest end allowed for this worker (P-68), or null when there is no current term. */
export async function zoneToday(deps: IdentityDeps, orgId: string) {
  const zone = await orgZone(deps, orgId);
  return { zone, today: todayIn(deps.now().getTime(), zone) };
}

export async function bounds(
  deps: IdentityDeps,
  orgId: string,
  limit: TermLimit,
  kind: WorkerAccess['kind'],
) {
  const { zone, today } = await zoneToday(deps, orgId);
  const term = termEndOf(limit);
  const latest = term === null ? null : kind === 'temporary' ? term : addDays(term, GRACE_DAYS);
  return { zone, today, latest };
}

export function beyond(date: string, latest: string | null): void {
  if (latest === null || date > latest) throw afterTerm();
}

/**
 * Extends a worker's access (P-49 (2), (5), P-68): later than now, no later than the term's last
 * day for a temporary worker, a fixed reason, an expected version. It clears the 7-day marker, so a new notice is due (R-NOT-050).
 */
// @rule R-ACC-033
export async function extendAccess(
  ctx: Ctx,
  unitPath: string,
  raw: unknown,
  limit: TermLimit,
  deps: IdentityDeps,
): Promise<Written<AccessChanged>> {
  const input = exactInput(raw, ['personId', 'newEndsOn', 'reason', 'version']);
  const m = await requireManage(ctx, unitPath, deps);
  const reason = requireReason(input['reason'], EXTEND_REASONS);
  const t = await loadTarget(deps, m, input['personId'], input['version']);
  const b = await bounds(deps, m.orgId, limit, t.access.kind);
  const newEndsOn = requireDate(input['newEndsOn'], 'end date');
  if (newEndsOn <= lastDayOf(t.access.endsAt, b.zone)) throw outOfRange();
  beyond(newEndsOn, b.latest);
  const next = { ...t.access, endsAt: endExclusive(newEndsOn, b.zone) };
  const active = t.current.active;
  return apply(
    ctx,
    t,
    { action: 'access.extended', reason, next, active, releaseFrom: null },
    deps,
  );
}

/**
 * Ends access early (P-49 (2)): the new end is today or later and before the current end. Shifts
 * that start at or after it are released at once by the caller (`releaseFrom`); a shift that has
 * started is never touched. The worker is never shown the reason (an early end is not discipline).
 */
// @rule R-ACC-033
export async function endEarly(
  ctx: Ctx,
  unitPath: string,
  raw: unknown,
  deps: IdentityDeps,
): Promise<Written<AccessChanged>> {
  const input = exactInput(raw, ['personId', 'newEndsOn', 'reason', 'version']);
  const m = await requireManage(ctx, unitPath, deps);
  const reason = requireReason(input['reason'], END_EARLY_REASONS);
  const t = await loadTarget(deps, m, input['personId'], input['version']);
  const b = await zoneToday(deps, m.orgId);
  const newEndsOn = requireDate(input['newEndsOn'], 'end date');
  const endsAt = endExclusive(newEndsOn, b.zone);
  if (newEndsOn < b.today || endsAt >= t.access.endsAt) throw outOfRange();
  if (!t.current.active) throw invalidInput('That access has already ended.');
  const next = { ...t.access, endsAt };
  return apply(
    ctx,
    t,
    { action: 'access.endedEarly', reason, next, active: true, releaseFrom: endsAt },
    deps,
  );
}
