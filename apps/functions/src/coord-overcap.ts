import { record } from '@scheduler/engine-audit';
import { previewForUnit } from '@scheduler/engine-hours';
import { HOURS_CATEGORY } from '@scheduler/engine-hours';
import { getOverCapRequest, listOverCapRequests, unwrapRead } from '@scheduler/engine-booking';
import type { ReadResult, RequestView, TxScope } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { addDays, isoWeekday, localDateKey, zonedToUtc } from '@scheduler/engine-rules';
import { examFacts, instant, rec } from './api-docs';
import { invalid, readInput, startRead } from './api-common';
import type { ApiRuntimes } from './api-common';
import {
  auditRefused,
  displayNames,
  orgInfo,
  parseUnit,
  refusal,
  requireUnitAdmin,
} from './coord-common';
import { orgPolicyOf } from './api-weeks';

export const OVERCAP_PAGE = 25;

/** Exactly these keys, in this order, and no cross-unit total (L18-1, R-HRS-044). */
export const NUMBER_KEYS = [
  'weekStart',
  'allocatedMinutes',
  'proctoringMinutes',
  'limitMinutes',
  'maxGradingMinutes',
  'approvable',
] as const;

/** The org-local midnight that starts the request's workweek, as a UTC instant. */
function weekStartOf(startsAt: number, zone: string, startDay: number): string {
  const today = localDateKey(startsAt, zone);
  const back = (isoWeekday(today) - startDay + 7) % 7;
  return new Date(zonedToUtc(addDays(today, -back), 0, zone)).toISOString();
}

/**
 * This unit's numbers for one request, from Hours' own preview, so `approvable` is the answer
 * `overcap.decide` reaches (R-API-032). The coordinator's own request is never approvable by them.
 */
async function numbersOf(scope: TxScope, ctx: Ctx, unitPath: string, v: RequestView) {
  const { orgId, unitId } = parseUnit(unitPath);
  const slot = rec(await scope.tx.get<unknown>(v.slotPath), 'slot');
  const startsAt = instant(slot['startsAt'], 'slot');
  const org = await orgPolicyOf(scope.tx, orgId);
  const input = {
    slotPath: v.slotPath,
    startsAt,
    minutes: slot['creditMinutes'] as number,
    requestExpiresAt: Date.parse(v.expiresAt),
  };
  const asWorker: Ctx = { orgId, pid: v.personId, oa: false, units: { [unitId]: ['worker'] } };
  const personPath = `orgs/${orgId}/people/${v.personId}`;
  const p = await previewForUnit(scope.tx, asWorker, personPath, unitPath, input, scope);
  return {
    weekStart: weekStartOf(startsAt, org.timeZone, org.policy.workweekStartDay),
    allocatedMinutes: p.allocatedMinutes,
    proctoringMinutes: p.workMinutes,
    limitMinutes: p.limitMinutes,
    maxGradingMinutes: p.maxGradingMinutes,
    approvable: p.approvable && v.personId !== ctx.pid,
  };
}

/** Adds the display fields and numbers; only a unit admin of the request's unit gets them. */
async function decorate(scope: TxScope, ctx: Ctx, unitPath: string, rows: readonly RequestView[]) {
  const { orgId } = parseUnit(unitPath);
  const people = [];
  for (const v of rows) {
    const p = await scope.tx.get<unknown>(`orgs/${orgId}/people/${v.personId}`);
    const doc = p === undefined ? undefined : rec(p, 'person');
    const name = typeof doc?.['displayName'] === 'string' ? doc['displayName'] : undefined;
    people.push({
      pid: v.personId,
      name: name === '' ? undefined : name,
    });
  }
  const names = displayNames(people);
  const out = [];
  for (const v of rows) {
    const eventPath = `${unitPath}/events/${v.eventId}`;
    const event = rec(await scope.tx.get<unknown>(eventPath), 'event');
    const facts = await examFacts(scope.tx, unitPath, eventPath, event);
    const shown = {
      ...v,
      requestPath: `${unitPath}/overcapRequests/${v.id}`,
      displayName: names.get(v.personId) as string,
      examTitle: facts.title,
      courseCode: facts.courseCode,
    };
    // One row whose numbers cannot be built (an inactive worker) never breaks the page: it shows
    // no numbers and is not approvable (T-88).
    try {
      out.push({ ...shown, numbers: await numbersOf(scope, ctx, unitPath, v) });
    } catch {
      out.push({ ...shown, approvable: false });
    }
  }
  return out;
}

async function recordEmpty(scope: TxScope, ctx: Ctx, unitPath: string): Promise<void> {
  const entry = {
    actorId: ctx.pid,
    action: 'overcap.listedEmpty',
    target: unitPath,
    categories: [HOURS_CATEGORY],
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: () => false });
}

const isAdmin = (ctx: Ctx, unitPath: string): boolean =>
  ctx.recordsOnly !== true && !!ctx.units[parseUnit(unitPath).unitId]?.includes('unit_admin');

/**
 * Callable `overcap.list` (R-API-032): a unit admin's audited page (at most 25: each row reads its
 * week's ledger) with display fields and this unit's numbers. In a trial organization the page is
 * empty (L18-6).
 */
// @rule R-API-032
export async function coordOvercapList(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await startRead(rawToken, rt);
  const input = readInput(data, ['unitPath', 'state'], ['afterId', 'limit']);
  const unitPath = String(input['unitPath']);
  parseUnit(unitPath);
  await requireUnitAdmin(rt, ctx, unitPath, HOURS_CATEGORY);
  const trial = (await orgInfo(rt, ctx.orgId)).kind === 'trial';
  if (trial) {
    await rt.booking.transact((scope) => recordEmpty(scope, ctx, unitPath));
    return { rows: [], nextAfter: null };
  }
  const asked = input['limit'];
  if (asked !== undefined && (!Number.isSafeInteger(asked) || (asked as number) < 1))
    throw invalid();
  const query = {
    ...input,
    limit: Math.min((asked as number | undefined) ?? OVERCAP_PAGE, OVERCAP_PAGE),
  };
  delete (query as Record<string, unknown>)['unitPath'];
  const result = await rt.booking.transact(async (scope) => {
    const out = await listOverCapRequests(ctx, unitPath, query, scope);
    if (!out.ok) return out;
    // Audit takes no read without a subject, so an empty page writes an ordinary entry (checklist 62).
    if (out.value.rows.length === 0) await recordEmpty(scope, ctx, unitPath);
    const rows = await decorate(scope, ctx, unitPath, out.value.rows);
    return { ok: true, value: { rows, nextAfter: out.value.nextAfter } } as const;
  });
  return unwrapRead(result as ReadResult<{ rows: readonly unknown[]; nextAfter: string | null }>);
}

/**
 * Callable `overcap.get` (R-API-032): one audited read. The request's own worker gets the plain
 * view (self read); a unit admin gets the display fields and numbers. Every other caller is
 * refused and audited (L18-9); a trial organization refuses everyone (L18-6).
 */
// @rule R-API-032
export async function coordOvercapGet(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await startRead(rawToken, rt);
  const input = readInput(data, ['requestPath']);
  const path = String(input['requestPath']);
  const m =
    /^orgs\/([A-Za-z0-9_-]+)\/units\/([A-Za-z0-9_-]+)\/overcapRequests\/[A-Za-z0-9_-]+$/.exec(path);
  if (m === null) throw invalid();
  const unitPath = path.split('/overcapRequests/')[0] as string;
  // Before any read: the caller's own organization, and a unit admin or worker of that unit. A
  // request in another unit or organization answers like one that does not exist (P-44, L18-9).
  const held =
    ctx.recordsOnly !== true && m[1] === ctx.orgId ? (ctx.units[m[2] as string] ?? []) : [];
  if (!held.includes('unit_admin') && !held.includes('worker')) {
    await auditRefused(rt, ctx, path, HOURS_CATEGORY, 'NOT_AUTHORIZED');
    throw refusal();
  }
  const trial = (await orgInfo(rt, ctx.orgId)).kind === 'trial';
  if (trial) {
    await auditRefused(rt, ctx, path, HOURS_CATEGORY, 'NOT_AUTHORIZED');
    throw refusal();
  }
  try {
    const result = await rt.booking.transact(async (scope) => {
      const out = await getOverCapRequest(ctx, path, scope);
      if (!out.ok || !isAdmin(ctx, unitPath)) return out;
      const [row] = await decorate(scope, ctx, unitPath, [out.value]);
      return row === undefined ? out : ({ ok: true, value: row } as const);
    });
    return unwrapRead(result as ReadResult<Record<string, unknown>>);
  } catch (error) {
    if ((error as { code?: unknown }).code !== 'REQUEST_NOT_FOUND') throw error;
    await auditRefused(rt, ctx, path, HOURS_CATEGORY, 'NOT_AUTHORIZED');
    throw refusal();
  }
}
