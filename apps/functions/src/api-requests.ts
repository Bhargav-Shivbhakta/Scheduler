import { BookingError } from '@scheduler/engine-booking';
import type { TxScope } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { examFacts, instant, rec, str } from './api-docs';
import { workerUnits } from './api-common';
import type { ApiRuntimes } from './api-common';
import { weekView } from './api-hours';
import { fourWeeks, orgPolicyOf } from './api-weeks';

const DAY = 86_400_000;

export interface OwnRequest {
  readonly id: string;
  readonly unitPath: string;
  readonly doc: Record<string, unknown>;
}

/** The caller's own requests in their worker units: bounded by the query and by the unit count. */
export async function ownRequests(ctx: Ctx, rt: ApiRuntimes): Promise<OwnRequest[]> {
  const out: OwnRequest[] = [];
  for (const id of workerUnits(ctx)) {
    const unitPath = `orgs/${ctx.orgId}/units/${id}`;
    for (const row of await rt.queries.ownRequests(unitPath, ctx.pid, 50)) {
      const doc = rec(row.data, 'request');
      if (doc['personId'] === ctx.pid) out.push({ id: row.id, unitPath, doc });
    }
  }
  return out;
}

const isOpen = (r: OwnRequest): boolean =>
  r.doc['state'] === 'pending' || r.doc['state'] === 'awaiting_worker';

/** Requests that ended in the last 7 days, as the screen's one-time outcomes (OC-15). */
export async function outcomesOf(scope: TxScope, requests: readonly OwnRequest[], now: number) {
  const kinds = ['approved', 'declined', 'expired'] as const;
  const out = [];
  for (const r of requests) {
    const kind = kinds.find((k) => k === r.doc['state']);
    const ended = instant(r.doc['decidedAt'] ?? r.doc['expiresAt'], 'request');
    if (kind === undefined || now - ended >= 7 * DAY) continue;
    out.push({ id: r.id, kind, title: await examName(scope, r) });
  }
  return out;
}

/** The exam's display name from Calendar ("title, course code"), never the raw event ID. */
async function examName(scope: TxScope, r: OwnRequest): Promise<string> {
  const eventPath = str(r.doc['slotPath'], 'request').split('/slots/')[0] as string;
  const event = rec(await scope.tx.get<unknown>(eventPath), 'event');
  const facts = await examFacts(scope.tx, r.unitPath, eventPath, event);
  return `${facts.title}, ${facts.courseCode}`;
}

const invalid = (what: string) =>
  new BookingError('RECORD_INVALID', `The stored ${what} record is not valid.`);

function count(v: unknown, what: string): number {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v;
  throw invalid(what);
}

/** Open requests as slots: `requested` while the coordinator decides, `moved` after an admin move. */
export async function requestSlots(ctx: Ctx, scope: TxScope, requests: readonly OwnRequest[]) {
  const slots = [];
  for (const r of requests.filter(isOpen)) {
    const slotPath = str(r.doc['slotPath'], 'request');
    const eventPath = slotPath.split('/slots/')[0] as string;
    const event = rec(await scope.tx.get<unknown>(eventPath), 'event');
    const facts = await examFacts(scope.tx, r.unitPath, eventPath, event);
    const expiresAt = str(r.doc['expiresAt'], 'request');
    const moved = r.doc['state'] === 'awaiting_worker';
    const policy = rec(await scope.tx.get<unknown>(`${r.unitPath}/policies/current`), 'policy');
    const lateHours = count(policy['lateDropHours'], 'policy');
    slots.push({
      slotPath,
      eventPath,
      title: facts.title,
      startsAt: str(event['startsAt'], 'event'),
      endsAt: str(event['endsAt'], 'event'),
      courseCode: facts.courseCode,
      location: facts.location,
      state: moved ? ('moved' as const) : ('requested' as const),
      lateFrom: new Date(instant(event['startsAt'], 'event') - lateHours * 3_600_000).toISOString(),
      request: { expiresAt, approvable: true },
      ...(moved ? { move: await moveNumbers(ctx, scope, r, expiresAt) } : {}),
    });
  }
  return slots;
}

async function moveNumbers(ctx: Ctx, scope: TxScope, r: OwnRequest, expiresAt: string) {
  const org = await orgPolicyOf(scope.tx, ctx.orgId);
  const weeks = fourWeeks(scope.now().getTime(), org.timeZone, org.policy.workweekStartDay);
  const week = weeks.find((w) => w.weekKey === r.doc['weekKey']);
  if (week === undefined) throw invalid('request');
  const view = await weekView(ctx, scope, week, {
    weeks,
    limitMinutes: org.policy.softWeeklyMinutes,
  });
  const minutes = count(r.doc['requestedMinutes'], 'request');
  const unitId = r.unitPath.split('/')[3] as string;
  const name = str(rec(await scope.tx.get<unknown>(r.unitPath), 'unit')['name'], 'unit');
  // A unit with no allocation entry this week has nothing allocated: that is zero by meaning.
  const allocated = view.units.find((u) => u.unit.id === unitId)?.allocatedMinutes ?? 0;
  return {
    decideBy: expiresAt,
    numbers: {
      weekStart: view.weekStart,
      allocatedMinutes: allocated,
      proctoringMinutes: view.proctoringMinutes,
      limitMinutes: view.limitMinutes,
      thisShiftMinutes: minutes,
      newGradingMaxMinutes: Math.max(0, view.limitMinutes - view.proctoringMinutes),
      unitLabel: name,
      expiresAt,
    },
  };
}
