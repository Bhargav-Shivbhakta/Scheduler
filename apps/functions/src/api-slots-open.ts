import { eligibilityFor } from '@scheduler/engine-booking';
import type { EligibilityReader } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { examFacts, instant, rec, str } from './api-docs';
import { readInput, startRead, workerUnits } from './api-common';
import type { ApiRuntimes } from './api-common';

export const MAX_OPEN_EXAMS = 200;
const WINDOW_MS = 14 * 86_400_000;

/** Open, unheld spots of an event for this caller; a held slot is taken for everyone else (checklist 35). */
async function spotsLeft(r: EligibilityReader, eventPath: string, pid: string): Promise<number> {
  const now = r.now().getTime();
  let spots = 0;
  for (const row of await r.listAll<unknown>(`${eventPath}/slots`)) {
    const slot = rec(row.data, 'slot');
    if (slot['state'] !== 'open') continue;
    if (slot['held'] !== true) {
      spots += 1;
      continue;
    }
    const hold = await r.get<{ until?: unknown; holderId?: unknown; requestId?: unknown }>(
      `${eventPath}/slots/${row.id}/private/hold`,
    );
    const live = hold !== undefined && typeof hold.until === 'number' && hold.until > now;
    const mine = live && hold.requestId === null && hold.holderId === pid;
    if (!live || mine) spots += 1;
  }
  return spots;
}

async function oneExam(r: EligibilityReader, ctx: Ctx, u: OpenUnit, ev: unknown, id: string) {
  const unitPath = `orgs/${ctx.orgId}/units/${u.id}`;
  const eventPath = `${unitPath}/events/${id}`;
  const event = rec(ev, 'event');
  const left = await spotsLeft(r, eventPath, ctx.pid);
  if (left === 0) return undefined;
  const facts = await examFacts(r, unitPath, eventPath, event);
  return {
    eventPath,
    holdSlotPath: null,
    title: facts.title,
    startsAt: str(event['startsAt'], 'event'),
    endsAt: str(event['endsAt'], 'event'),
    unit: { id: u.id, name: u.name },
    courseCode: facts.courseCode,
    location: facts.location,
    spotsLeft: left,
    eligibility: await eligibilityFor(r, eventPath, ctx.pid),
  };
}

export const EVENT_PAGE = 200;
export const MAX_EVENT_PAGES = 10;

/**
 * One unit's open exams, soonest first: the query is read page by page and the exam limit applies
 * after the full-event filter, so a full exam never hides a later open one (checklist 37). The
 * next page starts at the last start time; ids already seen are skipped.
 */
async function unitExams(r: EligibilityReader, ctx: Ctx, rt: ApiRuntimes, unit: OpenUnit) {
  const unitPath = `orgs/${ctx.orgId}/units/${unit.id}`;
  const now = r.now().getTime();
  const to = new Date(now + WINDOW_MS).toISOString();
  const seen = new Set<string>();
  const exams = [];
  let from = new Date(now).toISOString();
  let size = EVENT_PAGE;
  for (let reads = 0; reads < MAX_EVENT_PAGES; reads += 1) {
    const rows = await rt.queries.lockedEvents(unitPath, from, to, size);
    const fresh = rows.filter((row) => !seen.has(row.id));
    for (const row of fresh) {
      seen.add(row.id);
      const exam = await oneExam(r, ctx, unit, row.data, row.id);
      if (exam !== undefined) exams.push(exam);
      if (exams.length >= MAX_OPEN_EXAMS) return exams;
    }
    const last = rows[rows.length - 1];
    if (rows.length < size || last === undefined) return exams;
    // A page of only known events means many start at the same time: read a bigger page.
    if (fresh.length === 0) size += EVENT_PAGE;
    else from = str(rec(last.data, 'event')['startsAt'], 'event');
  }
  return exams;
}

export interface OpenUnit {
  readonly id: string;
  readonly name: string;
}

/**
 * Callable `slots.listOpen`: the caller's own worker units, and their locked, not started events
 * with a spot left, soonest first (R-API-012). Snapshot reads only; no transaction.
 */
// @rule R-API-012
export async function slotsListOpen(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  readInput(data, []);
  const ctx = await startRead(rawToken, rt);
  return rt.view(async (r) => {
    const units: OpenUnit[] = [];
    const found = [];
    for (const id of workerUnits(ctx)) {
      const doc = rec(await r.get<unknown>(`orgs/${ctx.orgId}/units/${id}`), 'unit');
      const unit = { id, name: str(doc['name'], 'unit') };
      units.push(unit);
      found.push(...(await unitExams(r, ctx, rt, unit)));
    }
    found.sort((a, b) => instant(a.startsAt, 'event') - instant(b.startsAt, 'event'));
    const exams = found.slice(0, MAX_OPEN_EXAMS);
    const surveys = rec((await r.get<unknown>(`orgs/${ctx.orgId}/flags/current`)) ?? {}, 'flags');
    return { units, exams, surveysEnabled: surveys['surveysEnabled'] === true, pendingSurveys: 0 };
  });
}
