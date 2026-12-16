import { BookingError } from './errors';
import type { Env } from './load';

/**
 * A host of the offering cannot take its worker slots or hold them. The hosts are the offering's
 * CURRENT hosts, read in this transaction, not the copy on the event, which can be out of date.
 */
// @rule R-STF-007
export function requireNotHost(env: Env, pid: string): void {
  if (env.offering.hostIds.includes(pid))
    throw new BookingError('NOT_ELIGIBLE', 'A host cannot take a worker slot.', 'IS_HOST');
}
