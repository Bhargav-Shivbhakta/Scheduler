import { BookingError } from '@scheduler/engine-booking';
import { examFacts, instant, rec, str } from './api-docs';
import type { Reader } from './api-docs';
import { invalid, readInput, startRead } from './api-common';
import type { ApiRuntimes } from './api-common';
import {
  auditRead,
  auditRefused,
  decodeCursor,
  encodeCursor,
  parseUnit,
  requireUnitAdmin,
} from './coord-common';

export const EVENTS_PAGE = 50;
export const MAX_RANGE_DAYS = 120;
const DAY = 86_400_000;
const CATEGORY = 'events';

type State = 'draft' | 'locked' | 'frozen' | 'cancelled';

/** The screen's state of an event: `frozen` once the check-in window has opened (or it is over). */
function stateOf(status: unknown, startsAt: number, windowMin: number, now: number): State {
  if (status === 'scheduled') return 'draft';
  if (status === 'cancelled') return 'cancelled';
  const frozen = status === 'completed' || now >= startsAt - windowMin * 60_000;
  return frozen ? 'frozen' : 'locked';
}

async function windowOf(r: Reader, unitPath: string): Promise<number> {
  const w = rec(await r.get<unknown>(`${unitPath}/policies/current`), 'policy')['checkInWindow'];
  if (typeof w !== 'number' || !Number.isSafeInteger(w) || w < 0)
    throw new BookingError('RECORD_INVALID', 'The stored policy record is not valid.');
  return w;
}

async function rooms(r: Reader, orgId: string, ids: unknown): Promise<string[]> {
  const out: string[] = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    const loc = await r.get<{ name?: unknown; code?: unknown }>(`orgs/${orgId}/locations/${id}`);
    const name = typeof loc?.name === 'string' ? loc.name : '';
    const code = typeof loc?.code === 'string' ? loc.code : '';
    out.push(`${name} ${code}`.trim());
  }
  return out;
}

/** A slot is filled once it is neither open, closed nor cancelled. */
const NOT_FILLED = ['open', 'closed', 'cancelled'];

async function oneEvent(
  rt: ApiRuntimes,
  r: Reader & { now(): Date },
  unitPath: string,
  row: { id: string; data: unknown },
  win: number,
) {
  const { orgId } = parseUnit(unitPath);
  const event = rec(row.data, 'event');
  const eventPath = `${unitPath}/events/${row.id}`;
  const facts = await examFacts(r, unitPath, eventPath, event);
  const slots = await rt.queries.firstDocs(`${eventPath}/slots`, 200);
  const state = stateOf(
    event['status'],
    instant(event['startsAt'], 'event'),
    win,
    r.now().getTime(),
  );
  const required = event['requiredSlots'];
  if (typeof required !== 'number')
    throw new BookingError('RECORD_INVALID', 'The stored event record is not valid.');
  return {
    eventPath,
    title: facts.title,
    courseCode: facts.courseCode,
    startsAt: str(event['startsAt'], 'event'),
    endsAt: str(event['endsAt'], 'event'),
    state,
    rooms: await rooms(r, orgId, event['locationIds']),
    requiredSlots: required,
    filledSlots: slots.filter((s) => !NOT_FILLED.includes(String(rec(s.data, 'slot')['state'])))
      .length,
    canEdit: state === 'draft' || state === 'locked',
  };
}

function range(input: Record<string, unknown>): [string, string] {
  const [from, to] = [Date.parse(String(input['from'])), Date.parse(String(input['to']))];
  const bad =
    Number.isNaN(from) || Number.isNaN(to) || from > to || to - from > MAX_RANGE_DAYS * DAY;
  if (bad) throw invalid();
  return [new Date(from).toISOString(), new Date(to).toISOString()];
}

/**
 * Callable `events.listUnit` (R-API-033): a unit admin's exams in a range of at most 120 days,
 * 50 to a page, with state, times, rooms and required and filled slot counts; no worker names.
 * `from` after `to`, a longer range or a cursor from another unit is INVALID_INPUT, audited.
 */
// @rule R-API-033
export async function eventsListUnit(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const ctx = await startRead(rawToken, rt);
  const input = readInput(data, ['unitPath', 'from', 'to'], ['cursor']);
  const unitPath = String(input['unitPath']);
  parseUnit(unitPath);
  await requireUnitAdmin(rt, ctx, unitPath, CATEGORY);
  const after = decodeCursor(input['cursor'], 'events', unitPath, 2);
  let bounds: [string, string] | undefined;
  try {
    bounds = range(input);
  } catch {
    bounds = undefined;
  }
  if (bounds === undefined || (input['cursor'] !== undefined && after === undefined)) {
    await auditRefused(rt, ctx, unitPath, CATEGORY, 'INVALID_INPUT');
    throw invalid();
  }
  const rows = await rt.queries.unitEvents(
    unitPath,
    bounds[0],
    bounds[1],
    after as [string, string] | undefined,
    EVENTS_PAGE + 1,
  );
  const shown = rows.slice(0, EVENTS_PAGE);
  const out = await rt.view(async (r) => {
    const win = await windowOf(r, unitPath);
    const list = [];
    for (const row of shown) list.push(await oneEvent(rt, r, unitPath, row, win));
    return list;
  });
  await auditRead(rt, ctx, unitPath, CATEGORY, 'events.listed');
  const last = shown[shown.length - 1];
  const key =
    last === undefined ? [] : [str(rec(last.data, 'event')['startsAt'], 'event'), last.id];
  const next = rows.length > EVENTS_PAGE ? encodeCursor('events', unitPath, key) : null;
  return { events: out, nextCursor: next };
}
