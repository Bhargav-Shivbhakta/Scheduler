import { startFanOut } from './jobs';
import { parseEventPath } from './paths';
import { codeOf, text, toAdmins, toHosts, toPerson, unitOf } from './handlers-send';
import type { Handler, Scope } from './handlers-types';

export type { ConsumerDeps, Handler, Scope } from './handlers-types';
export { personOf, text, toAdmins, toHosts, toPerson, unitOf } from './handlers-send';
export type { PersonOpts } from './handlers-send';

/** The slot opening for every eligible worker, once the event locks (R-NOT-003, R-CLM-001). */
const eventLocked: Handler = async (s) => {
  const ref = parseEventPath(text(s.p['path']));
  const startsAt = await s.d.directory.startOf(s.orgId, ref.path);
  await startFanOut(
    s.tx,
    s.orgId,
    {
      kind: 'slots_open',
      eventId: ref.eventId,
      unitId: ref.unitId,
      data: { path: ref.path },
      startsAt,
      audience: 'eligible',
      target: ref.path,
    },
    s.d,
  );
};

/** Offers one open slot to the eligible workers only (shuffled, one shared release time). */
async function offer(s: Scope, slot: string): Promise<void> {
  const ref = parseEventPath(slot);
  const startsAt = await s.d.directory.startOf(s.orgId, ref.path);
  const spec = { kind: 'slot_reopened' as const, eventId: s.eventId, unitId: ref.unitId, startsAt };
  await startFanOut(
    s.tx,
    s.orgId,
    { ...spec, data: { path: slot }, audience: 'eligible', target: slot },
    s.d,
  );
}

/** A freed spot: eligible workers hear a slot reopened and the host gets a short notice (P-44). */
async function reopen(s: Scope, slot: string): Promise<void> {
  await offer(s, slot);
  await toHosts(s, 'host_slot_reopened', parseEventPath(slot).path);
}

/**
 * An over-20 hold ended and the slot reopened (T2-008 emits `slot.holdEnded {path, state, reason}`).
 * Only eligible workers are offered the slot. Hosts are told nothing: they must not learn that a
 * request ended, so neither `host_slot_reopened` nor any other host notice is sent (R-NOT-040).
 */
// @rule R-NOT-040
const holdEnded: Handler = async (s) => {
  const slot = text(s.p['path']);
  text(s.p['reason']);
  if (text(s.p['state']) !== 'open') return;
  await offer(s, slot);
};

/** A drop: the spot reopens, and the dropper gets a receipt. */
const slotReleased: Handler = async (s) => {
  const slot = text(s.p['path']);
  await reopen(s, slot);
  await toPerson(s, 'shift_released', { path: slot, item: 'dropped' }, slot);
};

/**
 * A spot an admin freed: the person is told the fixed reason. Only a roster removal reopens it
 * here; a change completes with `slot.reopened` for every open slot, and a cancelled event has
 * nothing to re-offer (Legal L10-7).
 */
// @rule R-NOT-031
const slotUnassigned: Handler = async (s) => {
  const slot = text(s.p['path']);
  const reason = codeOf(s.p['reason']);
  await toPerson(s, 'shift_released', { path: slot, item: reason }, slot);
  if (reason === 'roster_removal' || reason === 'access_ended') await reopen(s, slot);
};

const slotMoved: Handler = (s) =>
  toPerson(s, 'shift_changed', { path: text(s.p['path']) }, text(s.p['path']));

const allocationChanged: Handler = (s) =>
  toPerson(s, 'allocation_changed', { unitId: unitOf(s), weekKey: text(s.p['weekKey']) });

const review =
  (kind: string): Handler =>
  (s) =>
    toAdmins(s, kind, unitOf(s), { unitId: unitOf(s) } as never);

const keptCheckedIn: Handler = async (s) => {
  const ref = parseEventPath(text(s.p['path']));
  await toAdmins(s, 'review_kept_checked_in', ref.unitId, { path: text(s.p['path']) });
};

const decided =
  (item: string): Handler =>
  async (s) => {
    const path = text(s.p['path']);
    await toPerson(s, 'overcap_decided', { path, item }, path);
    if (item === 'expired') await review('review_overcap')(s);
  };

const hostNotice =
  (kind: string): Handler =>
  (s) =>
    toHosts(s, kind, text(s.p['path']));

/**
 * Domain events that cause messages. The `overcap.*` names and payloads are this engine's
 * assumption until T2-008 lands (reported to the CTO); a payload that does not match is logged and
 * marked processed, so a bad event never retries for days.
 */
export const HANDLERS: Readonly<Record<string, Handler>> = {
  'event.locked': eventLocked,
  'event.changed': hostNotice('host_event_changed'),
  'event.cancelling': hostNotice('host_event_cancelled'),
  'slot.released': slotReleased,
  'slot.unassigned': slotUnassigned,
  'slot.holdEnded': holdEnded,
  'slot.moved': slotMoved,
  'ledger.allocationChanged': allocationChanged,
  'ledger.restoreSkipped': review('review_restore_skipped'),
  'ledger.overSoftLimit': review('review_over_soft_limit'),
  'booking.changeKeptCheckedIn': keptCheckedIn,
  'overcap.requested': review('review_overcap'),
  'overcap.approved': decided('approved'),
  'overcap.declined': decided('declined'),
  'overcap.expired': decided('expired'),
};
