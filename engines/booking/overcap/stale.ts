import { recordInvalid } from '../errors';
import type { Env } from '../load';
import { requestPathOf } from '../paths';
import type { TxScope } from '../ports';
import { iso } from '../validate';
import { parseRequest } from './docs';
import { trailRequest } from './trail';
import type { RequestDoc } from './types';

/**
 * A slot whose request hold ran out reads as open (R-HRS-057): the transaction that is about to
 * take the slot (a claim or a new request) first marks the old request expired and tells its
 * worker and coordinator, so the end is never silent. It writes only the request: the caller
 * rewrites the slot, and the old worker's stale reference is ignored once it is past its expiry.
 * A marker whose request is missing, not open, or not yet expired is a broken record and fails closed.
 */
export async function expireStaleHold(scope: TxScope, env: Env, now: number): Promise<void> {
  const id = env.hold?.requestId;
  if (id === undefined || id === null) return;
  const path = requestPathOf(env.unitPath, id);
  const request = parseRequest(await scope.tx.get<unknown>(path));
  const stale = request.state === 'pending' && now >= Date.parse(request.expiresAt);
  if (!stale || request.origin !== 'claim') throw recordInvalid('request');
  const done: RequestDoc = {
    ...request,
    state: 'expired',
    decidedAt: iso(now),
    version: request.version + 1,
  };
  scope.tx.set(path, done);
  await trailRequest(scope, env.ref.orgId, {
    actorId: 'system',
    name: 'expired',
    requestPath: path,
    request: done,
  });
}
