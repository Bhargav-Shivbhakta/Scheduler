import type { BookingTx } from '../booking';
import { rowOf } from './admin-reads';
import type { CheckinRow } from './admin-reads';
import { parseCheckin } from './docs';
import { invalidInput } from './errors';
import { checkCtx } from './guard';
import { checkinPathOf, parseEventPath } from './paths';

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
