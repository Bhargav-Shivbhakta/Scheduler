import { record, recordRead } from '@scheduler/engine-audit';
import type { Disclosure } from '@scheduler/engine-audit';
import { HOURS_CATEGORY } from '@scheduler/engine-hours';
import type { Ctx } from '@scheduler/engine-identity';
import type { TxScope } from '@scheduler/engine-booking';
import { rec } from './api-docs';
import { invalid, readInput, startRead } from './api-common';
import type { ApiRuntimes } from './api-common';
import { auditRefused, decodeCursor, displayNames, encodeCursor, orgInfo } from './coord-common';
import { parseUnit, requireUnitAdmin } from './coord-common';

export const MEMBERS_PAGE = 50;

interface Access {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly kind: 'term' | 'temporary';
  readonly setBy: 'import' | 'coordinator';
}

const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v !== '' ? v : undefined;

/** The worker window as stored; a malformed one is a broken record, never a default. */
function accessOf(raw: unknown): Access | undefined {
  if (raw === undefined) return undefined;
  const a = rec(raw, 'membership');
  const kind = a['kind'] === 'temporary' ? 'temporary' : a['kind'] === 'term' ? 'term' : undefined;
  const setBy =
    a['setBy'] === 'coordinator' ? 'coordinator' : a['setBy'] === 'import' ? 'import' : undefined;
  const [startsAt, endsAt] = [text(a['startsAt']), text(a['endsAt'])];
  if (kind === undefined || setBy === undefined || startsAt === undefined || endsAt === undefined)
    throw invalid();
  return { startsAt, endsAt, kind, setBy };
}

/** This unit's assigned shifts after now, counted from the person's booking records (L18-4). */
async function futureShifts(scope: TxScope, orgId: string, pid: string, unitId: string) {
  const docs = await scope.tx.listPage<unknown>(`orgs/${orgId}/people/${pid}/booking`, {
    limit: 10,
  });
  const now = scope.now().getTime();
  let count = 0;
  for (const d of docs) {
    const list = rec(d.data, 'booking')['assignments'];
    for (const a of Array.isArray(list) ? list : []) {
      const r = rec(a, 'booking');
      if (r['unitId'] === unitId && Date.parse(String(r['startsAt'])) > now) count += 1;
    }
  }
  return count;
}

const emptyEntry = (ctx: Ctx, unitPath: string) => ({
  actorId: ctx.pid,
  action: 'members.listedEmpty',
  target: unitPath,
  categories: [HOURS_CATEGORY],
});

const roleOf = (roles: readonly unknown[]): 'worker' | 'host' | 'unit_admin' =>
  roles.includes('worker') ? 'worker' : roles.includes('host') ? 'host' : 'unit_admin';

async function nameOf(scope: TxScope, orgId: string, pid: string, trial = false) {
  const doc = await scope.tx.get<unknown>(`orgs/${orgId}/people/${pid}`);
  const p = doc === undefined ? undefined : rec(doc, 'person');
  return { name: text(p?.['displayName']), removed: trial && p?.['status'] === 'removed' };
}

interface Raw {
  readonly id: string;
  readonly data: unknown;
}

async function rowOf(scope: TxScope, unitPath: string, r: Raw, names: Map<string, string>) {
  const { orgId, unitId } = parseUnit(unitPath);
  const m = rec(r.data, 'membership');
  const access = accessOf(m['workerAccess']);
  const roles = Array.isArray(m['roles']) ? (m['roles'] as unknown[]) : [];
  const open = m['active'] === true && roles.includes('worker') && access !== undefined;
  const live = open && Date.parse((access as Access).endsAt) > scope.now().getTime();
  const setter = access?.setBy === 'coordinator' ? text(m['updatedBy']) : undefined;
  const by = setter === undefined ? undefined : await nameOf(scope, orgId, setter);
  // The setter's name goes through the same guard as every display name (an `@` is never shown).
  const setterName =
    setter === undefined || by?.name === undefined
      ? null
      : (displayNames([{ pid: setter, name: by.name }]).get(setter) as string);
  return {
    membershipPath: `${unitPath}/memberships/${r.id}`,
    personId: r.id,
    displayName: names.get(r.id) as string,
    role: roleOf(roles),
    kind: access?.kind ?? 'term',
    startsAt: access?.startsAt ?? null,
    endsAt: access?.endsAt ?? null,
    setBy: access === undefined ? null : { role: access.setBy, displayName: setterName },
    active: live,
    recordsOnly: !live && access !== undefined,
    version: typeof m['version'] === 'number' ? m['version'] : 0,
    futureShifts: live ? await futureShifts(scope, orgId, r.id, unitId) : 0,
  };
}

const isWorkerRow = (r: Raw): boolean => {
  const m = rec(r.data, 'membership');
  return (
    m['workerAccess'] !== undefined || (Array.isArray(m['roles']) && m['roles'].includes('worker'))
  );
};

/**
 * Callable `members.list` (R-API-031): a unit admin's page of the unit's workers, at most 50. No
 * email, no employee ID, no hours, no drops, lateness or check-ins (L18-11). Each page writes one
 * disclosure naming the people returned (L18-3); the cursor names its unit.
 */
// @rule R-API-031
export async function membersList(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await startRead(rawToken, rt);
  const input = readInput(data, ['unitPath'], ['cursor']);
  const unitPath = String(input['unitPath']);
  parseUnit(unitPath);
  await requireUnitAdmin(rt, ctx, unitPath, HOURS_CATEGORY);
  const after = decodeCursor(input['cursor'], 'members', unitPath, 1);
  if (input['cursor'] !== undefined && after === undefined) {
    await auditRefused(rt, ctx, unitPath, HOURS_CATEGORY, 'INVALID_INPUT');
    throw invalid();
  }
  const trial = (await orgInfo(rt, ctx.orgId)).kind === 'trial';
  return rt.booking.transact((scope) => page(scope, ctx, unitPath, after?.[0], trial));
}

async function page(
  scope: TxScope,
  ctx: Ctx,
  unitPath: string,
  afterId: string | undefined,
  trial: boolean,
) {
  const { orgId } = parseUnit(unitPath);
  const found = await scope.tx.listPage<unknown>(`${unitPath}/memberships`, {
    limit: MEMBERS_PAGE + 1,
    ...(afterId === undefined ? {} : { afterId }),
  });
  const more = found.length > MEMBERS_PAGE;
  const raws = found.slice(0, MEMBERS_PAGE);
  const people = [];
  for (const r of raws)
    if (isWorkerRow(r)) people.push({ pid: r.id, ...(await nameOf(scope, orgId, r.id, trial)) });
  const names = displayNames(people);
  const rows = [];
  for (const r of raws) if (isWorkerRow(r)) rows.push(await rowOf(scope, unitPath, r, names));
  const d: Disclosure = {
    subjectIds: rows.map((r) => r.personId),
    recipient: ctx.pid,
    recipientKind: trial ? 'trial_participant' : 'school_official',
    basis: trial ? 'trial_consent' : 'legitimate_educational_interest',
    purpose: 'staff_management',
    categories: [HOURS_CATEGORY],
  };
  if (rows.length > 0) await recordRead(scope.auditTx, ctx, unitPath, d, scope);
  else
    await record(scope.auditTx, ctx.orgId, emptyEntry(ctx, unitPath), {
      ...scope,
      allowField: () => false,
    });
  const last = raws[raws.length - 1];
  const next = more && last !== undefined ? encodeCursor('members', unitPath, [last.id]) : null;
  return { members: rows, nextCursor: next };
}
