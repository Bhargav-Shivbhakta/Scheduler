import type { TxScope } from '../ports';
import { nowMs } from '../validate';
import { endRequest, SYSTEM } from './end';
import { loadRequest } from './load';
import { isOpen } from './timing';
import type { VoidReason } from './types';

/**
 * A move, a cancellation or a roster removal ends an open request as `voided` and gives its slot
 * back (R-HRS-058): a held slot reopens (cancelled when the event was cancelled), a kept assignment
 * is released with the event's own reason. It is never a drop and feeds no score or discipline.
 * Returns false, writing nothing, for a request that already ended (a repeat does nothing twice).
 */
// @rule R-HRS-058
export async function voidRequest(
  scope: TxScope,
  requestPath: string,
  cause: VoidReason,
): Promise<boolean> {
  const l = await loadRequest(scope, requestPath);
  if (!isOpen(l.request)) return false;
  const { env, person, request } = l;
  const toState = cause === 'event_cancelled' ? 'cancelled' : 'open';
  const now = nowMs(scope.now);
  const args = { scope, env, person, requestPath, request, actorId: SYSTEM, now, toState } as const;
  await endRequest({ ...args, state: 'voided', endReason: cause });
  return true;
}
