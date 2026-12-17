import { accessError } from './errors';
import { REOPEN_REASONS, loadTarget, requireManage, requireReason } from './access-guard';
import type { Target } from './access-guard';
import { apply, zoneToday } from './access-manage';
import type { AccessChanged } from './access-manage';
import { ceilingFor, refuseBeyond } from './access-ceiling';
import type { TermLimit } from './access-ceiling';
import { endExclusive, outOfRange, requireDate } from './access-time';
import { exactInput } from './access-guard';
import { membershipChangedEvent } from './membership-event';
import { orgPath, personPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, DomainEvent, Written } from './types';

function reopenEvent(t: Target, orgId: string, unitId: string, deps: IdentityDeps): DomainEvent {
  const roles = [...new Set([...(t.current.active ? t.current.roles : []), 'worker' as const])];
  return membershipChangedEvent(
    {
      orgPath: orgPath(orgId),
      unitId,
      personId: t.pid,
      roles,
      previousRoles: t.current.active ? t.current.roles : [],
    },
    deps,
  );
}

/**
 * Reopens ended access with a new window starting now (P-49 (5)); released shifts are not given
 * back, and devices and the calendar link are registered again. Within the same term ceiling (P-68).
 */
// @rule R-ACC-033
// @rule R-ACC-036
export async function reopenAccess(
  ctx: Ctx,
  unitPath: string,
  raw: unknown,
  limit: TermLimit,
  deps: IdentityDeps,
): Promise<Written<AccessChanged>> {
  const input = exactInput(raw, ['personId', 'newEndsOn', 'reason', 'version']);
  const m = await requireManage(ctx, unitPath, deps);
  const reason = requireReason(input['reason'], REOPEN_REASONS);
  const t = await loadTarget(deps, m, input['personId'], input['version'], true);
  const b = await zoneToday(deps, m.orgId);
  const nowMs = deps.now().getTime();
  const open = t.current.active && t.current.roles.includes('worker');
  if (open && Date.parse(t.access.endsAt) > nowMs)
    throw accessError('ALREADY_A_WORKER', 'This person already has access in this unit.');
  const newEndsOn = requireDate(input['newEndsOn'], 'end date');
  if (newEndsOn < b.today) throw outOfRange('reopen');
  const latest = await ceilingFor(deps, m.orgId, limit, t.access, b.zone);
  refuseBeyond(newEndsOn, latest, t.access.kind);
  const roles = [...new Set([...(t.current.active ? t.current.roles : []), 'worker' as const])];
  const next = {
    ...t.access,
    startsAt: deps.now().toISOString(),
    endsAt: endExclusive(newEndsOn, b.zone),
  };
  const out = apply(
    ctx,
    t,
    { action: 'access.reopened', reason, next, active: true, releaseFrom: null, roles },
    deps,
  );
  if (t.person.status === 'removed') {
    const back = { ...t.person, status: 'active' as const, updatedAt: deps.now().toISOString() };
    deps.tx.set(personPath(m.orgId, t.pid), { ...back, updatedBy: ctx.pid });
  }
  return { ...out, events: [reopenEvent(t, m.orgId, m.unitId, deps)] };
}
