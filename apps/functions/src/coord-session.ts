import { localDateKey } from '@scheduler/engine-rules';
import { rec, str } from './api-docs';
import { readInput, startRead } from './api-common';
import type { ApiRuntimes } from './api-common';
import { secondFactor } from './api-prefs';
import { auditRead, orgInfo } from './coord-common';
import type { OrgInfo } from './coord-common';

type RoleName = 'worker' | 'host' | 'unit_admin' | 'org_admin';
const ORDER: readonly RoleName[] = ['worker', 'host', 'unit_admin', 'org_admin'];

interface TermView {
  readonly termId: string | null;
  readonly termEndsOn: string | null;
}

/** The term whose first and last day include today in the org zone; none means both are null. */
async function currentTerm(rt: ApiRuntimes, orgId: string, today: string): Promise<TermView> {
  const rows = await rt.queries.firstDocs(`orgs/${orgId}/terms`, 200);
  const hits = rows
    .map((r) => ({ id: r.id, ...(r.data as { startsOn?: unknown; endsOn?: unknown }) }))
    .filter(
      (t) =>
        typeof t.startsOn === 'string' &&
        typeof t.endsOn === 'string' &&
        t.startsOn <= today &&
        today <= t.endsOn,
    )
    .sort((a, b) => String(a.startsOn).localeCompare(String(b.startsOn)));
  const hit = hits[hits.length - 1];
  return hit === undefined
    ? { termId: null, termEndsOn: null }
    : { termId: hit.id, termEndsOn: hit.endsOn as string };
}

/** Where a trial's last day falls in the org zone (a date, not an instant). */
function trialEndsOn(org: OrgInfo, zone: string): string | undefined {
  const ms = org.trialEndsAt === null ? Number.NaN : Date.parse(org.trialEndsAt);
  return Number.isNaN(ms) ? undefined : localDateKey(ms, zone);
}

/**
 * Callable `session.me` (R-API-030): who the caller is, built only from the verified session. A
 * records-only session gets `recordsOnly: true` and nothing else about the org (L18-8). Admin roles
 * withheld for a missing second factor are absent and `needsSecondFactor` is true.
 */
// @rule R-API-030
export async function sessionMe(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await startRead(rawToken, rt);
  readInput(data, []);
  const org = await orgInfo(rt, ctx.orgId);
  await auditRead(rt, ctx, `orgs/${ctx.orgId}/people/${ctx.pid}`, 'identity', 'session.read');
  const base = { orgId: ctx.orgId, orgKind: org.kind };
  if (ctx.recordsOnly === true)
    return { ...base, recordsOnly: true as const, roles: [], units: [] };
  const held = new Set<RoleName>(Object.values(ctx.units).flat());
  if (ctx.oa) held.add('org_admin');
  const admin = Object.entries(ctx.units)
    .filter(([, roles]) => roles.includes('unit_admin'))
    .map(([id]) => id)
    .sort();
  return rt.view(async (r) => {
    const units = [];
    for (const id of admin) {
      const doc = rec(await r.get<unknown>(`orgs/${ctx.orgId}/units/${id}`), 'unit');
      units.push({ id, name: str(doc['name'], 'unit') });
    }
    const profile = rec(await r.get<unknown>(`orgs/${ctx.orgId}/public/profile`), 'profile');
    const zone = str(profile['timezone'], 'profile');
    const term = await currentTerm(rt, ctx.orgId, localDateKey(r.now().getTime(), zone));
    const trial = org.kind === 'trial' ? trialEndsOn(org, zone) : undefined;
    return {
      ...base,
      recordsOnly: false as const,
      roles: ORDER.filter((x) => held.has(x)),
      units,
      ...secondFactor(ctx),
      ...term,
      ...(trial === undefined ? {} : { trialEndsOn: trial }),
    };
  });
}
