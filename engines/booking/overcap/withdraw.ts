import type { Ctx } from '../../identity';
import type { SlotResult } from '../claim';
import type { Env } from '../load';
import { BookingError } from '../errors';
import { checkCtx, requireUnitRole } from '../guard';
import { parseRequestPath, unitPathOf } from '../paths';
import type { BookingRuntime, TxScope } from '../ports';
import { nowMs } from '../validate';
import { endRequest } from './end';
import { loadRequest, refused, requireRequester, runOutcome } from './load';
import type { Loaded } from './load';
import { isLive, isOpen } from './timing';
import type { RequestDoc, RequestState } from './types';

export interface RequestEnd {
  readonly requestPath: string;
  readonly state: RequestState;
  readonly version: number;
}

const endOf = (requestPath: string, r: RequestDoc): RequestEnd => ({
  requestPath,
  state: r.state,
  version: r.version,
});

/** The worker's own end of an open request: withdrawn, or expired when it had already run out. */
export async function endAsWorker(scope: TxScope, pid: string, l: Loaded) {
  const now = nowMs(scope.now);
  const live = isLive(Date.parse(l.request.expiresAt), now);
  const state = live ? 'withdrawn' : 'expired';
  return endRequest({
    scope,
    env: l.env,
    person: l.person,
    requestPath: l.requestPath,
    request: l.request,
    actorId: live ? pid : 'system',
    state,
    endReason: null,
    now,
    toState: 'open',
  });
}

async function withdrawOnce(ctx: Ctx, requestPath: string, scope: TxScope) {
  const ref = parseRequestPath(requestPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const l = await loadRequest(scope, requestPath);
  requireRequester(ctx, l.request);
  if (l.request.state === 'withdrawn')
    return { ok: true, value: endOf(requestPath, l.request) } as const;
  if (!isOpen(l.request)) throw new BookingError('REQUEST_NOT_PENDING', 'This request is closed.');
  const done = await endAsWorker(scope, ctx.pid, l);
  const value = endOf(requestPath, done);
  return done.state === 'expired'
    ? refused(new BookingError('REQUEST_EXPIRED', 'This request has expired.'))
    : ({ ok: true, value } as const);
}

/**
 * The worker takes back their own open request (or chooses Release for an admin move): a held
 * slot reopens, a kept assignment is released with `hours_limit`, and neither is a drop (R-HRS-052,
 * R-HRS-058). A request already past its expiry ends as expired instead. Repeating the call
 * changes nothing.
 */
// @rule R-HRS-052
export async function withdrawOverCap(ctx: unknown, requestPath: string, runtime: BookingRuntime) {
  const who = checkCtx(ctx);
  parseRequestPath(requestPath);
  return runOutcome(runtime, (scope) => withdrawOnce(who, requestPath, scope));
}

/** The worker drops a kept slot that still waits on a request: that is Release, never a drop. */
export async function releaseKeptSlot(
  scope: TxScope,
  ctx: Ctx,
  requestPath: string,
  env: Env,
): Promise<SlotResult> {
  const l = await loadRequest(scope, requestPath);
  requireRequester(ctx, l.request);
  await endAsWorker(scope, ctx.pid, l);
  return {
    slotPath: env.slotPath,
    state: 'open',
    version: env.slot.version + 1,
    minutes: env.slot.creditMinutes,
    existing: false,
  };
}
