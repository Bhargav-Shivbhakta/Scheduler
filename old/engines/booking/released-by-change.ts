import type { Env } from './load';
import { parseEventPath } from './paths';
import type { SnapshotReader, TxScope } from './ports';
import type { ReleaseReason } from './types';
import { iso } from './validate';

export interface ReleasedNote {
  readonly reason: ReleaseReason;
  readonly releasedAt: string;
}

export const markerOf = (orgId: string, pid: string, eventId: string): string =>
  `orgs/${orgId}/people/${pid}/releasedByChange/${eventId}`;

/**
 * Written in the same transaction as the `slot.unassigned` event of a change or cancel: a
 * server-only note, one per person and event, so the released worker can open the notice they were
 * sent (R-API-016). It holds the reason and the time, and nothing about anyone else.
 */
// @rule R-API-016
export function noteReleasedByChange(
  scope: TxScope,
  env: Env,
  pid: string,
  reason: ReleaseReason,
  now: number,
): void {
  const note: ReleasedNote = { reason, releasedAt: iso(now) };
  scope.tx.set(markerOf(env.ref.orgId, pid, env.ref.eventId), note);
}

/**
 * Cleared in the transaction that gives the person a spot on the event again (they claim again, or
 * the spot is assigned to them): the old notice no longer describes their situation (R-API-016).
 */
// @rule R-API-016
export function clearReleasedNote(scope: TxScope, env: Env, pid: string): void {
  scope.tx.delete(markerOf(env.ref.orgId, pid, env.ref.eventId));
}

/** Read-only: whether this event's change released the person's spot (R-API-016). */
// @rule R-API-016
export async function releasedByChange(
  reader: Pick<SnapshotReader, 'get'>,
  eventPath: string,
  pid: string,
): Promise<ReleasedNote | undefined> {
  const ref = parseEventPath(eventPath);
  const note = await reader.get<ReleasedNote>(markerOf(ref.orgId, pid, ref.eventId));
  const ok =
    note !== undefined && typeof note.reason === 'string' && typeof note.releasedAt === 'string';
  return ok ? note : undefined;
}
