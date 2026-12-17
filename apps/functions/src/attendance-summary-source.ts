import { readEventCheckins, unwrapRead as unwrapCheckins } from '@scheduler/engine-attendance';
import { readEventAssignments, unwrapRead as unwrapAssignments } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import type {
  EventLister,
  ReportScope,
  ShiftFact,
  ShiftPage,
  ShiftSource,
} from '@scheduler/engine-reporting';
import { factOf, invalidRecord } from './attendance-summary-facts';
import type { CheckinView, ShiftBase } from './attendance-summary-facts';

/** A unit-month holds at most this many events for one summary; more is refused, never cut off. */
const EVENT_CAP = 100;
const asRec = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

interface Context {
  readonly title: string;
  readonly course: string;
}

async function contextOf(scope: ReportScope, eventPath: string): Promise<Context | undefined> {
  const e = asRec(await scope.tx.get<unknown>(eventPath));
  if (typeof e['kind'] !== 'string' || typeof e['offeringId'] !== 'string')
    throw invalidRecord('event');
  if (e['status'] === 'cancelled') return undefined;
  const unitPath = eventPath.split('/events/')[0] as string;
  const o = asRec(await scope.tx.get<unknown>(`${unitPath}/offerings/${e['offeringId']}`));
  if (typeof o['subject'] !== 'string' || typeof o['catalog'] !== 'string')
    throw invalidRecord('offering');
  return { title: e['kind'], course: `${o['subject']} ${o['catalog']}` };
}

function baseOf(
  personId: string,
  slotPath: string,
  slot: unknown,
  c: Context,
): ShiftBase | undefined {
  const s = asRec(slot);
  const [startsAt, endsAt] = [Date.parse(String(s['startsAt'])), Date.parse(String(s['endsAt']))];
  const credit = s['creditMinutes'];
  if (Number.isNaN(startsAt) || Number.isNaN(endsAt) || !Number.isSafeInteger(credit))
    throw invalidRecord('slot');
  if (s['state'] === 'cancelled' || s['state'] === 'open' || s['state'] === 'closed')
    return undefined;
  const eventId = slotPath.split('/')[5] as string;
  return { personId, eventId, slotPath, startsAt, endsAt, creditMinutes: credit as number, ...c };
}

/** An event's shifts for a unit admin: every assigned slot with its worker's check-in, by audited reads. */
async function eventFacts(ctx: Ctx, eventPath: string, scope: ReportScope): Promise<ShiftFact[]> {
  const c = await contextOf(scope, eventPath);
  if (c === undefined) return [];
  const assigned = unwrapAssignments(await readEventAssignments(ctx, eventPath, scope));
  const checkins = unwrapCheckins(await readEventCheckins(ctx, eventPath, scope));
  const byPerson = new Map(checkins.map((r) => [r.personId, r as CheckinView]));
  const out: ShiftFact[] = [];
  for (const a of assigned) {
    if (a.assigneeId === null) continue;
    const base = baseOf(a.assigneeId, a.slotPath, await scope.tx.get<unknown>(a.slotPath), c);
    if (base !== undefined) out.push(factOf(base, byPerson.get(a.assigneeId), null));
  }
  return out;
}

async function eventIdsIn(
  lister: EventLister,
  unitPath: string,
  range: { fromMs: number; toMs: number },
) {
  const ids: string[] = [];
  let after: string | undefined;
  for (let i = 0; i <= EVENT_CAP; i += 1) {
    const page = await lister(unitPath, range, after, 100);
    ids.push(...page.ids);
    if (page.next === undefined) return { ids, truncated: false };
    if (ids.length > EVENT_CAP) break;
    after = page.next;
  }
  return { ids, truncated: true };
}

/** A worker's own shifts in a unit, found through their own booking record and their own check-in records. */
async function ownFacts(
  ctx: Ctx,
  unitPath: string,
  range: { fromMs: number; toMs: number },
  scope: ReportScope,
) {
  const terms = await scope.tx.listPage<unknown>(`orgs/${ctx.orgId}/people/${ctx.pid}/booking`, {
    limit: 50,
  });
  const out: ShiftFact[] = [];
  for (const t of terms) {
    const list = asRec(t.data)['assignments'];
    if (!Array.isArray(list)) throw invalidRecord('booking');
    for (const raw of list) {
      const a = asRec(raw);
      const at = a['startsAt'];
      if (typeof at !== 'number' || at < range.fromMs || at >= range.toMs) continue;
      if (typeof a['slotPath'] !== 'string' || !a['slotPath'].startsWith(`${unitPath}/`)) continue;
      const eventPath = a['slotPath'].split('/slots/')[0] as string;
      const c = await contextOf(scope, eventPath);
      const base =
        c && baseOf(ctx.pid, a['slotPath'], await scope.tx.get<unknown>(a['slotPath']), c);
      if (!base) continue;
      const path = `${unitPath}/checkins/${base.eventId}_${ctx.pid}`;
      out.push(factOf(base, (await scope.tx.get<CheckinView>(path)) ?? undefined, path));
    }
  }
  return out.sort((x, y) => x.startsAt - y.startsAt);
}

const page = (facts: ShiftFact[], limit: number): ShiftPage => ({
  facts: facts.slice(0, limit),
  truncated: facts.length > limit,
});

/**
 * The summary's source: Booking's and Attendance's own audited reads for a unit admin, and the
 * worker's own booking and check-in records for the worker. Only the unit's shifts are returned.
 */
export function createShiftSource(lister: EventLister): ShiftSource {
  return {
    async unitShifts(ctx, unitPath, range, scope, limit) {
      const { ids, truncated } = await eventIdsIn(lister, unitPath, range);
      if (truncated) return { facts: [], truncated: true };
      const facts: ShiftFact[] = [];
      for (const id of ids)
        facts.push(...(await eventFacts(ctx, `${unitPath}/events/${id}`, scope)));
      return page(facts, limit);
    },
    async ownShifts(ctx, unitPath, range, scope, limit) {
      return page(await ownFacts(ctx, unitPath, range, scope), limit);
    },
  };
}
