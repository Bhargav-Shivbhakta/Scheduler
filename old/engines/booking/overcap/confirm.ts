import type { Ctx } from '../../identity';
import { BookingError } from '../errors';
import { checkCtx, requireUnitRole } from '../guard';
import { loadPerson } from '../load';
import { parseRequestPath, unitPathOf } from '../paths';
import type { BookingRuntime, TxScope } from '../ports';
import { nowMs } from '../validate';
import { parseRequestInput } from './input';
import type { RequestInput } from './input';
import { loadRequest, refused, requireRequester, runOutcome } from './load';
import { requireConfirmed } from './create';
import { numbersFor, previewFor, requireApprovable, requireEnabled } from './plan';
import { trailRequest } from './trail';
import { WORKER_TEXT_VERSION } from './text';
import { endAsWorker } from './withdraw';
import type { RequestEnd } from './withdraw';
import type { RequestDoc } from './types';

/** What the worker's answer changes: confirmed (an admin move's Keep) or reconfirmed (a bigger cut). */
function confirmed(r: RequestDoc, input: RequestInput, max: number): RequestDoc {
  const first = r.state === 'awaiting_worker';
  return {
    ...r,
    state: 'pending',
    workerConfirmed: true,
    confirmedMaxGradingMinutes: max,
    confirmationTextVersion: WORKER_TEXT_VERSION,
    reasonCode: first ? input.reasonCode : r.reasonCode,
    otherCampusJob: first ? input.otherCampusJob : r.otherCampusJob,
    version: r.version + 1,
  };
}

async function confirmOnce(ctx: Ctx, requestPath: string, input: RequestInput, scope: TxScope) {
  const ref = parseRequestPath(requestPath);
  requireUnitRole(ctx, unitPathOf(ref.orgId, ref.unitId), 'worker');
  const l = await loadRequest(scope, requestPath);
  requireRequester(ctx, l.request);
  if (l.request.state !== 'awaiting_worker' && l.request.state !== 'pending')
    throw new BookingError('REQUEST_NOT_PENDING', 'This request is closed.');
  const now = nowMs(scope.now);
  if (now >= Date.parse(l.request.expiresAt)) {
    await endAsWorker(scope, ctx.pid, l);
    return refused(new BookingError('REQUEST_EXPIRED', 'This request has expired.'));
  }
  requireEnabled(l.env);
  const person = await loadPerson(scope.tx, l.env, ctx.pid, nowMs(scope.now));
  const view = requireApprovable(
    await previewFor(scope, l.env, person, Date.parse(l.request.expiresAt)),
  );
  const max = requireConfirmed(input, numbersFor(l.env, view));
  const done = confirmed(l.request, input, max);
  scope.tx.set(requestPath, done);
  const name = l.request.state === 'pending' ? 'reconfirmed' : 'confirmed';
  await trailRequest(scope, ref.orgId, {
    actorId: ctx.pid,
    name,
    requestPath,
    request: done,
    extra: { maxMinutes: max },
  });
  return {
    ok: true,
    value: { requestPath, state: done.state, version: done.version } as RequestEnd,
  } as const;
}

/**
 * The worker's own answer on a request they already have. For an admin move this is Keep: they
 * confirm the same fixed text and reason codes as a claim and the request goes to the
 * coordinator (R-HRS-052). For an open request whose coordinator found the cut had grown, it is
 * the reconfirmation (R-HRS-056). The numbers come back as NEEDS_HOUR_REASON until the exact
 * maximum and text version are sent. Only the worker's own call can set the confirmation.
 */
// @rule R-HRS-052, R-HRS-056
export async function confirmOverCap(
  ctx: unknown,
  requestPath: string,
  rawInput: unknown,
  runtime: BookingRuntime,
) {
  const who = checkCtx(ctx);
  parseRequestPath(requestPath);
  const input = parseRequestInput(rawInput);
  return runOutcome(runtime, (scope) => confirmOnce(who, requestPath, input, scope));
}
