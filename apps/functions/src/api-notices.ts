import { releasedByChange } from '@scheduler/engine-booking';
import { parseEventPath } from '@scheduler/engine-calendar';
import { IdentityError } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { instant, rec, str, strings } from './api-docs';
import type { Reader } from './api-docs';
import { examFacts } from './api-docs';
import { readInput, startRead, text } from './api-common';
import type { ApiRuntimes } from './api-common';

/** One refusal for every case, so the answer never says whether an event exists (R-API-007). */
const refused = (): IdentityError =>
  new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');

interface Reading extends Reader {
  listAll<T>(path: string): Promise<{ id: string; data: T }[]>;
}

/** An assigned or checked-in slot of the event is the caller's, by its server-only assignment. */
async function isAssigned(r: Reading, eventPath: string, pid: string): Promise<boolean> {
  for (const row of await r.listAll<unknown>(`${eventPath}/slots`)) {
    const state = rec(row.data, 'slot')['state'];
    if (state !== 'assigned' && state !== 'checked_in') continue;
    const a = await r.get<{ assigneeId?: unknown }>(
      `${eventPath}/slots/${row.id}/private/assignment`,
    );
    if (a?.assigneeId === pid) return true;
  }
  return false;
}

async function roomName(r: Reader, orgId: string, ids: unknown): Promise<string> {
  const first = strings(ids, 'change')[0];
  if (first === undefined) return '';
  const place = await r.get<{ name?: unknown }>(`orgs/${orgId}/locations/${first}`);
  return typeof place?.name === 'string' ? place.name : '';
}

/** Who may open the notice: a host of the event, a worker with a spot on it, or one it released. */
async function viewerOf(r: Reading, ctx: Ctx, eventPath: string, unitId: string) {
  const event = await r.get<unknown>(eventPath);
  if (event === undefined) return undefined;
  const roles = ctx.units[unitId] ?? [];
  const hosts = strings(rec(event, 'event')['hostIds'], 'event');
  if (roles.includes('host') && hosts.includes(ctx.pid)) return { released: false };
  if (!roles.includes('worker')) return undefined;
  if (await isAssigned(r, eventPath, ctx.pid)) return { released: false };
  const note = await releasedByChange(r, eventPath, ctx.pid);
  return note === undefined ? undefined : { released: true };
}

/**
 * Callable `notices.change` (C7): what changed about one exam, only for a host of it or a worker
 * with a spot on it. Everyone else, and an unknown or never-changed event, gets the same refusal.
 * The answer is the course, the exam title and the old and new time and room, nothing else.
 */
// @rule R-API-007, R-API-016
export async function noticesChange(rawToken: unknown, data: unknown, rt: ApiRuntimes) {
  const asked = text(readInput(data, ['eventPath'])['eventPath']);
  const ctx = await startRead(rawToken, rt);
  // The page knows only the unit and the event; the organization is always the caller's own.
  const eventPath = asked.startsWith('units/') ? `orgs/${ctx.orgId}/${asked}` : asked;
  return rt.view(async (r) => {
    let ref;
    try {
      ref = parseEventPath(eventPath);
    } catch {
      throw refused();
    }
    if (ref.orgId !== ctx.orgId) throw refused();
    const viewer = await viewerOf(r, ctx, eventPath, ref.unitId);
    if (viewer === undefined) throw refused();
    const last = await r.get<unknown>(`${eventPath}/private/lastChange`);
    if (last === undefined) throw refused();
    const change = rec(last, 'change');
    const [before, after] = [rec(change['before'], 'change'), rec(change['after'], 'change')];
    const event = rec(await r.get<unknown>(eventPath), 'event');
    const unitPath = `orgs/${ref.orgId}/units/${ref.unitId}`;
    const facts = await examFacts(r, unitPath, eventPath, event);
    const side = async (s: Record<string, unknown>) => ({
      startsAt: new Date(instant(s['startsAt'], 'change')).toISOString(),
      endsAt: new Date(instant(s['endsAt'], 'change')).toISOString(),
      room: await roomName(r, ref.orgId, s['locationIds']),
    });
    return {
      courseCode: facts.courseCode,
      title: str(facts.title, 'event'),
      was: await side(before),
      now: await side(after),
      released: viewer.released,
    };
  });
}
