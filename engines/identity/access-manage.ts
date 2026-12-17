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
import { endExclusive, lastDayOf, orgZone, outOfRange, requireDate, todayIn } from './access-time';
import { ceilingFor, refuseBeyond } from './access-ceiling';
import type { TermLimit } from './access-ceiling';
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

/** Today in the org zone, never the device's. */
export async function zoneToday(deps: IdentityDeps, orgId: string) {
  const zone = await orgZone(deps, orgId);
  return { zone, today: todayIn(deps.now().getTime(), zone) };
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
  const t = await loadTarget(deps, m, input['personId'], input['version'], true);
  if (!t.current.active || !t.current.roles.includes('worker'))
    throw invalidInput('That access has ended. Reopen it instead.');
  const b = await zoneToday(deps, m.orgId);
  const newEndsOn = requireDate(input['newEndsOn'], 'end date');
  if (newEndsOn <= lastDayOf(t.access.endsAt, b.zone)) throw outOfRange('extend');
  const latest = await ceilingFor(deps, m.orgId, limit, t.access, b.zone);
  refuseBeyond(newEndsOn, latest, t.access.kind);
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
  if (!t.current.active || !t.current.roles.includes('worker'))
    throw invalidInput('That access has already ended.');
  // Never store an end before the start: an end at or before `startsAt` is refused (verifier M3).
  if (newEndsOn < b.today || endsAt >= t.access.endsAt || endsAt <= t.access.startsAt)
    throw outOfRange('endEarly');
  const next = { ...t.access, endsAt };
  return apply(
    ctx,
    t,
    { action: 'access.endedEarly', reason, next, active: true, releaseFrom: endsAt },
    deps,
  );
}
