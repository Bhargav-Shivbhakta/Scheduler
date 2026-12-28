import type { BookingTx } from '../booking';
import { rowOf } from './admin-reads';
import type { CheckinRow } from './admin-reads';
import { parseCheckin } from './docs';
import { invalidInput } from './errors';
import { checkCtx } from './guard';
import { checkinPathOf, parseEventPath } from './paths';
import { parseSubstitution } from './substitution';

export interface OwnCheckin {
  /** Where the record is (the worker's own, never another's). */
  readonly path: string;
  /** The record, or undefined when none exists yet. */
  readonly row: CheckinRow | undefined;
}

/**
 * The caller's OWN check-in record for one event: the person is always the caller, so there is
 * no way to name another worker. Read-only and not audited here: the caller records the `self`
 * disclosure for the read it serves (T-60).
 */
// @rule R-CHK-018
export async function readOwnCheckin(
  rawCtx: unknown,
  tx: Pick<BookingTx, 'get'>,
  eventPath: string,
): Promise<OwnCheckin> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  if (ref.orgId !== ctx.orgId) throw invalidInput('The event is not in your organization.');
  const path = checkinPathOf(ref, ctx.pid);
  const raw = await tx.get<unknown>(path);
  return { path, row: raw === undefined ? undefined : rowOf(parseCheckin(raw)) };
}

/** A walk-in's own request that was not approved: declined by the coordinator, or not decided in time. */
export interface OwnWalkIn {
  readonly eventPath: string;
  readonly slotPath: string;
  readonly status: 'declined' | 'expired';
}

const MAX_OWN_WALK_INS = 100;

/**
 * The caller's OWN walk-in requests that were not approved (L16-8, R-CHK-039): the person is
 * always the caller. The record stays under retention `attendance`, so the walk-in can show it to
 * HR. It names no other person and no reason. Read-only; the caller records the `self` disclosure.
 */
// @rule R-CHK-039
export async function readOwnWalkIns(
  rawCtx: unknown,
  tx: Pick<BookingTx, 'listPage'>,
  unitPath: string,
): Promise<readonly OwnWalkIn[]> {
  const ctx = checkCtx(rawCtx);
  if (!new RegExp(`^orgs/${ctx.orgId}/units/[A-Za-z0-9_-]{1,64}$`).test(unitPath))
    throw invalidInput('The unit is not in your organization.');
  const listed = await tx.listPage<unknown>(`${unitPath}/substitutions`, {
    where: { field: 'walkInPersonId', equals: ctx.pid },
    limit: MAX_OWN_WALK_INS,
  });
  const out: OwnWalkIn[] = [];
  for (const d of listed) {
    const sub = parseSubstitution(d.data);
    if (sub.status !== 'declined' && sub.status !== 'expired') continue;
    out.push({
      eventPath: `${unitPath}/events/${sub.eventId}`,
      slotPath: sub.slotPath,
      status: sub.status,
    });
  }
  return out;
}
