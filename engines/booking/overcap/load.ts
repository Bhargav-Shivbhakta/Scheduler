import { nowMs } from '../validate';
import { IdentityError } from '../../identity';
import type { Ctx } from '../../identity';
import { record } from '../../audit';
import { HOURS_CATEGORY } from '../../hours';
import { BookingError, recordInvalid } from '../errors';
import { loadBooking, loadEnv } from '../load';
import type { BookingState, Env } from '../load';
import { parseRequestPath, parseSlotPath, unitPathOf } from '../paths';
import type { BookingRuntime, TxScope } from '../ports';
import { withRetry } from '../retry';
import { allowBookingField } from '../trail';
import { parseRequest } from './docs';
import type { RequestDoc } from './types';

export interface Loaded {
  readonly requestPath: string;
  readonly unitPath: string;
  readonly request: RequestDoc;
  readonly env: Env;
  readonly person: BookingState;
}

/** The request, its slot's environment and the worker's booking state, all read by path. */
export async function loadRequest(scope: TxScope, requestPath: string): Promise<Loaded> {
  const ref = parseRequestPath(requestPath);
  const raw = await scope.tx.get<unknown>(requestPath);
  if (raw === undefined)
    throw new BookingError('REQUEST_NOT_FOUND', 'This request does not exist.');
  const request = parseRequest(raw);
  const slot = parseSlotPath(request.slotPath);
  if (slot.orgId !== ref.orgId || slot.unitId !== ref.unitId || request.unitId !== ref.unitId)
    throw recordInvalid('request');
  const env = await loadEnv(scope.tx, request.slotPath);
  const person = await loadBooking(scope.tx, env, request.personId, nowMs(scope.now));
  return { requestPath, unitPath: unitPathOf(ref.orgId, ref.unitId), request, env, person };
}

/** The worker's own call: only the person the request is for (R-HRS-052). */
export function requireRequester(ctx: Ctx, request: RequestDoc): void {
  if (ctx.pid !== request.personId)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
}

/** A refusal that must still commit its own writes (an audit entry, an expiry): returned, thrown after. */
export type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };

export async function runOutcome<T>(
  runtime: BookingRuntime,
  body: (scope: TxScope) => Promise<Outcome<T>>,
): Promise<T> {
  const outcome = await withRetry(runtime, body);
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

export const refused = (error: Error): Outcome<never> => ({ ok: false, error });

/** A refused call writes its own audit entry (the call is returned, not thrown, so it commits). */
export async function refuseAudited(
  scope: Pick<TxScope, 'auditTx' | 'now' | 'newId'>,
  ctx: Ctx,
  requestPath: string,
  error: Error & { code: string },
): Promise<Outcome<never>> {
  const own = requestPath.startsWith(`orgs/${ctx.orgId}/`);
  const entry = {
    actorId: ctx.pid,
    action: 'overcap.refused',
    target: own ? requestPath : `orgs/${ctx.orgId}`,
    categories: [HOURS_CATEGORY],
    reason: error.code,
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowBookingField });
  return refused(error);
}
