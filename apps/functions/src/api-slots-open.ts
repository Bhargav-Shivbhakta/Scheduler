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

async function oneExam(r: EligibilityReader, ctx: Ctx, unit: unknown, ev: unknown, id: string) {
  const u = rec(unit, 'unit');
  const unitPath = `orgs/${ctx.orgId}/units/${str(u['id'], 'unit')}`;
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
    unit: { id: u['id'] as string, name: u['name'] as string },
    courseCode: facts.courseCode,
    location: facts.location,
    spotsLeft: left,
    eligibility: await eligibilityFor(r, eventPath, ctx.pid),
  };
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
    const now = r.now().getTime();
    const units: { id: string; name: string }[] = [];
    const found: { unit: unknown; id: string; data: unknown }[] = [];
    for (const id of workerUnits(ctx)) {
      const unitPath = `orgs/${ctx.orgId}/units/${id}`;
      const doc = rec(await r.get<unknown>(unitPath), 'unit');
      const unit = { id, name: str(doc['name'], 'unit') };
      units.push(unit);
      const rows = await rt.queries.lockedEvents(
        unitPath,
        new Date(now).toISOString(),
        new Date(now + WINDOW_MS).toISOString(),
        MAX_OPEN_EXAMS,
      );
      found.push(...rows.map((row) => ({ unit, id: row.id, data: row.data })));
    }
    found.sort(
      (a, b) =>
        instant(rec(a.data, 'event')['startsAt'], 'event') -
        instant(rec(b.data, 'event')['startsAt'], 'event'),
    );
    const exams = [];
    for (const f of found) {
      if (exams.length >= MAX_OPEN_EXAMS) break;
      const exam = await oneExam(r, ctx, f.unit, f.data, f.id);
      if (exam !== undefined) exams.push(exam);
    }
    const surveys = rec((await r.get<unknown>(`orgs/${ctx.orgId}/flags/current`)) ?? {}, 'flags');
    return { units, exams, surveysEnabled: surveys['surveysEnabled'] === true, pendingSurveys: 0 };
  });
}
