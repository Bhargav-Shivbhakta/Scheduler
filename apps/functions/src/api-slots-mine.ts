import { recordRead } from '@scheduler/engine-audit';
import { CONFIRM_WINDOW_MS, CONTEST_WINDOW_MS, readOwnCheckin } from '@scheduler/engine-attendance';
import { readOwnShifts, readSlotShift } from '@scheduler/engine-booking';
import type { OwnShift, SlotShift, TxScope } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { examFacts, instant, rec } from './api-docs';
import { readInput, startRead, workerUnits } from './api-common';
import type { ApiRuntimes } from './api-common';
import { outcomesOf, ownRequests, requestSlots } from './api-requests';

export const MAX_MY_SLOTS = 100;
const DAY = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString();

interface Row {
  readonly shift: OwnShift;
  readonly unitPath: string;
}

async function ownRows(ctx: Ctx, scope: TxScope, now: number): Promise<Row[]> {
  const rows: Row[] = [];
  for (const id of workerUnits(ctx)) {
    const unitPath = `orgs/${ctx.orgId}/units/${id}`;
    const range = { fromMs: now - 8 * DAY, toMs: now + 400 * DAY };
    for (const shift of await readOwnShifts(ctx, scope.tx, unitPath, range))
      if (shift.endsAt >= now - 7 * DAY) rows.push({ shift, unitPath });
  }
  return rows.sort((a, b) => a.shift.startsAt - b.shift.startsAt).slice(0, MAX_MY_SLOTS);
}

/** Changed after the claim and the exam is not over: what changed, and where the notice is (R-API-013). */
async function changeOf(scope: TxScope, eventPath: string, claimedAt: number) {
  const last = await scope.tx.get<unknown>(`${eventPath}/private/lastChange`);
  if (last === undefined) return undefined;
  const c = rec(last, 'change');
  if (instant(c['changedAt'], 'change') <= claimedAt) return undefined;
  const [b, a] = [rec(c['before'], 'change'), rec(c['after'], 'change')];
  const time = b['startsAt'] !== a['startsAt'] || b['endsAt'] !== a['endsAt'];
  const room = JSON.stringify(b['locationIds']) !== JSON.stringify(a['locationIds']);
  const [, , , unitId, , eventId] = eventPath.split('/');
  const what = time && room ? 'both' : room ? 'room' : 'time';
  return { what, noticeUrl: `#/notices/${unitId}/${eventId}` } as const;
}

/** What the screen needs to say about the check-in of one shift. */
function checkinState(own: Awaited<ReturnType<typeof readOwnCheckin>>, slot: SlotShift) {
  const missedAt = own.row?.status === 'no_check_in' ? own.row.at : null;
  const done = slot.state === 'checked_in' || slot.state === 'completed';
  const state = missedAt !== null ? 'no_checkin' : done ? 'checked_in' : 'assigned';
  const noCheckin =
    missedAt === null
      ? {}
      : {
          noCheckin: {
            confirmBy: iso(Date.parse(missedAt) + CONFIRM_WINDOW_MS),
            contestBy: iso(Date.parse(missedAt) + CONTEST_WINDOW_MS),
            checkinPath: own.path,
          },
        };
  return { state, noCheckin } as const;
}

async function oneSlot(ctx: Ctx, scope: TxScope, row: Row, now: number) {
  const { shift, unitPath } = row;
  const eventPath = `${unitPath}/events/${shift.eventId}`;
  const event = rec(await scope.tx.get<unknown>(eventPath), 'event');
  const facts = await examFacts(scope.tx, unitPath, eventPath, event);
  const slot = await readSlotShift(scope.tx, shift.slotPath);
  const own = await readOwnCheckin(ctx, scope.tx, eventPath);
  const policy = rec(await scope.tx.get<unknown>(`${unitPath}/policies/current`), 'policy');
  const claimed = rec(
    await scope.tx.get<unknown>(`${shift.slotPath}/private/assignment`),
    'assignment',
  );
  const check = checkinState(own, slot);
  const lateMs = (policy['lateDropHours'] as number) * 3_600_000;
  const change =
    shift.endsAt > now
      ? await changeOf(scope, eventPath, instant(claimed['claimedAt'], 'assignment'))
      : undefined;
  const slotOut = {
    slotPath: shift.slotPath,
    eventPath,
    title: facts.title,
    startsAt: iso(shift.startsAt),
    endsAt: iso(shift.endsAt),
    courseCode: facts.courseCode,
    location: facts.location,
    state: check.state,
    lateFrom: iso(instant(event['startsAt'], 'event') - lateMs),
    ...(change === undefined ? {} : { change }),
    ...check.noCheckin,
  };
  return { slot: slotOut, read: own.row !== undefined };
}

/**
 * Callable `slots.listMine` (R-API-013): the caller's own shifts (ended at most 7 days ago, at most
 * 100) with check-in state and any change since the claim, their open requests as `requested` or
 * `moved`, and their requests that ended in the last 7 days. Reading own check-in records is logged
 * as one `self` disclosure.
 */
// @rule R-API-013
export async function slotsListMine(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  readInput(data, []);
  const ctx = await startRead(rawToken, rt);
  const requests = await ownRequests(ctx, rt);
  return rt.booking.transact(async (scope) => {
    const now = scope.now().getTime();
    const slots = [];
    let touched = false;
    for (const row of await ownRows(ctx, scope, now)) {
      const one = await oneSlot(ctx, scope, row, now);
      slots.push(one.slot);
      touched = touched || one.read;
    }
    if (touched) {
      const disclosure = {
        subjectIds: [ctx.pid],
        recipient: ctx.pid,
        recipientKind: 'self',
        basis: 'own_record',
        purpose: 'inspection',
        categories: ['attendance'],
      } as const;
      await recordRead(
        scope.auditTx,
        ctx,
        `orgs/${ctx.orgId}/people/${ctx.pid}`,
        disclosure,
        scope,
      );
    }
    const open = await requestSlots(ctx, scope, requests);
    return { slots: [...slots, ...open], outcomes: await outcomesOf(scope, requests, now) };
  });
}
