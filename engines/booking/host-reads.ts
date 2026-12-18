import { IdentityError } from '../identity';
import { parseSlot } from './docs';
import { recordInvalid } from './errors';
import { checkCtx, requireUnitRole } from './guard';
import { parseEventPath, slotsOf, unitPathOf } from './paths';
import type { SnapshotReader } from './ports';
import type { SlotState } from './types';
import { asRecord, isId } from './validate';

/** The only three states a host is ever shown. */
export type HostSlotState = 'open' | 'assigned' | 'checked_in';

export interface HostSlotRow {
  readonly slotPath: string;
  readonly state: HostSlotState;
}

/**
 * What a host sees of a slot (T-56). A held slot is `open`, so an approved over-20 request reads
 * open, then assigned, exactly as a direct claim does. A slot nobody can take (`closed`,
 * `cancelled`) is left out; `completed` reads `checked_in` and `no_show` reads `assigned`.
 */
// @rule R-PRV-031
export const HOST_VIEW: Readonly<Record<SlotState, HostSlotState | null>> = {
  closed: null,
  cancelled: null,
  open: 'open',
  assigned: 'assigned',
  no_show: 'assigned',
  unconfirmed: 'assigned',
  checked_in: 'checked_in',
  completed: 'checked_in',
};

/**
 * A host of the event's offering (the offering's current hosts, the same source the rules use) lists the slots of the event
 * with their host view. Hosts have no direct read of slot documents (T-56), so this is the way.
 * Names nobody, and carries no hold, expiry or request.
 */
// @rule R-PRV-031
export async function readHostSlots(
  rawCtx: unknown,
  eventPath: string,
  reader: SnapshotReader,
): Promise<readonly HostSlotRow[]> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'host');
  const event = asRecord(await reader.get<unknown>(eventPath));
  if (event === undefined || !isId(event['offeringId'])) throw recordInvalid('event');
  const offering = asRecord(
    await reader.get<unknown>(
      `${unitPathOf(ref.orgId, ref.unitId)}/offerings/${event['offeringId']}`,
    ),
  );
  const hosts = offering?.['hostIds'];
  if (!Array.isArray(hosts)) throw recordInvalid('offering');
  if (!hosts.includes(ctx.pid))
    throw new IdentityError('NOT_AUTHORIZED', 'You are not a host of this event.');
  const rows: HostSlotRow[] = [];
  for (const s of await reader.listAll<unknown>(slotsOf(eventPath))) {
    const state = HOST_VIEW[parseSlot(s.data).state];
    if (state !== null) rows.push({ slotPath: `${slotsOf(eventPath)}/${s.id}`, state });
  }
  return rows;
}
