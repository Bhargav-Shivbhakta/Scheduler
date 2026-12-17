import { invalidInput } from './errors';
import { requireDate } from './access-time';
import { withMarker } from './access-manage';
import { checkTermEnd, termAccessEnd, unitTermPath } from './access-term';
import type { UnitTermDoc } from './access-term';
import { exactInput } from './access-guard';
import { parseWorkerAccess } from './access-window';
import { requireRole } from './guards';
import { membershipPath, parseUnitPath } from './paths';
import type { IdentityDeps } from './ports';
import type { Ctx, MembershipDoc, Written } from './types';
import { requireId } from './validate';

export interface TermEndSet {
  readonly termId: string;
  readonly endsOn: string;
  readonly before: string | null;
}

/**
 * The unit admin sets the last day workers of one term may work (P-49 (1)). It is never defaulted
 * in code: the setup screen pre-fills the term's last day and the admin confirms. The composition
 * root passes the term's last day and the unit's last event day, which this engine cannot read.
 * Setting it does not change anyone; `applyTermEnd` re-applies it to the term's workers in pages.
 */
// @rule R-ACC-031
export async function setTermAccessEnd(
  ctx: Ctx,
  unitPath: string,
  raw: unknown,
  limits: { readonly termEndsOn: string; readonly lastEventOn: string | null },
  deps: IdentityDeps,
): Promise<Written<TermEndSet>> {
  const input = exactInput(raw, ['termId', 'endsOn']);
  requireRole(ctx, unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const termId = requireId(input['termId'], 'term');
  const endsOn = requireDate(input['endsOn'], 'access end');
  checkTermEnd(endsOn, {
    termEndsOn: requireDate(limits.termEndsOn, 'term end'),
    lastEventOn: limits.lastEventOn === null ? null : requireDate(limits.lastEventOn, 'event day'),
  });
  const path = unitTermPath(orgId, unitId, termId);
  const found = await deps.tx.get<UnitTermDoc>(path);
  const before = found?.workerAccessEndsOn ?? null;
  const at = deps.now().toISOString();
  deps.tx.set(path, { workerAccessEndsOn: endsOn, updatedAt: at, updatedBy: ctx.pid });
  const audit = {
    actorId: ctx.pid,
    action: 'access.termEndSet',
    target: path,
    before: { endsOn: before },
    after: { endsOn, termId },
    at,
  };
  return { value: { termId, endsOn, before }, audit: [audit], events: [] };
}

export interface TermReapplied {
  readonly changed: boolean;
  /** Set when the end got earlier: shifts from this instant on are released, like an early end. */
  readonly releaseFrom: string | null;
  readonly endsAt: string | null;
  /** The new end is within 7 days: queue the 7-day notice in this same transaction. */
  readonly noticeNow: boolean;
}

/** The latest end among the worker's terms, from the unit's own term settings. */
async function latestEnd(
  deps: IdentityDeps,
  orgId: string,
  unitId: string,
  ids: readonly string[],
) {
  let latest = '';
  for (const id of ids) {
    const end = await termAccessEnd(deps, orgId, unitId, id);
    if (end > latest) latest = end;
  }
  if (latest === '') throw invalidInput('The access end could not be worked out.');
  return latest;
}

const NOTHING: Written<TermReapplied> = {
  value: { changed: false, releaseFrom: null, endsAt: null, noticeNow: false },
  audit: [],
  events: [],
};

/**
 * Re-applies a term's access end to one of its workers: the end becomes the latest end among the
 * terms the worker is on (R-ACC-031). A shorter end behaves like an early end. Temporary
 * workers are never touched. One membership per transaction.
 */
// @rule R-ACC-031
export async function applyTermEnd(
  ctx: Ctx,
  unitPath: string,
  personId: unknown,
  termId: unknown,
  deps: IdentityDeps,
): Promise<Written<TermReapplied>> {
  requireRole(ctx, unitPath, 'unit_admin');
  const { orgId, unitId } = parseUnitPath(unitPath);
  const pid = requireId(personId, 'person');
  const term = requireId(termId, 'term');
  const path = membershipPath(orgId, unitId, pid);
  const m = await deps.tx.get<MembershipDoc>(path);
  if (!m?.active || !m.roles.includes('worker')) return NOTHING;
  const access = parseWorkerAccess(m.workerAccess);
  if (access.kind !== 'term' || !access.termIds.includes(term)) return NOTHING;
  const latest = await latestEnd(deps, orgId, unitId, access.termIds);
  if (latest === access.endsAt) return NOTHING;
  const at = deps.now().toISOString();
  const marked = withMarker({ ...access, endsAt: latest }, deps.now().getTime());
  const next = { ...m, workerAccess: marked.access, version: (m.version ?? 0) + 1 };
  deps.tx.set(path, { ...next, updatedAt: at, updatedBy: ctx.pid });
  const before = { endsAt: access.endsAt };
  const audit = {
    actorId: ctx.pid,
    action: 'access.termEndApplied',
    target: path,
    before,
    after: { endsAt: latest, termId: term },
    at,
  };
  const releaseFrom = latest < access.endsAt ? latest : null;
  const value = { changed: true, releaseFrom, endsAt: latest, noticeNow: marked.noticeNow };
  return { value, audit: [audit], events: [] };
}
