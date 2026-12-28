import { invalidInput } from '../errors';
import { requestsOf, parseUnitPath, requestPathOf } from '../paths';
import type { BookingRuntime, TxScope } from '../ports';
import { withRetry } from '../retry';
import { isId, nowMs } from '../validate';
import { endRequest, SYSTEM } from './end';
import { loadRequest } from './load';
import { trailRequest } from './trail';
import { isLive } from './timing';
import { MAX_PENDING_PAGE } from './types';
import type { RequestState } from './types';

export const SWEEP_STATES: readonly RequestState[] = ['pending', 'awaiting_worker'];

export interface SweepOutcome {
  readonly expired: number;
  readonly reminded: number;
  /** Requests the job could not handle now (path and a fixed code); the rest were still handled. */
  readonly failed: readonly SweepFailure[];
  /** Pass as `after` to continue; null when both pages were short. */
  readonly next: SweepCursor | null;
}

export interface SweepFailure {
  readonly path: string;
  readonly code: string;
}

type Step = 'expired' | 'reminded' | 'skipped';

/** One request in its own transaction: expired at or after its expiry, else the halfway reminder. */
// @rule R-HRS-052
async function sweepOne(scope: TxScope, requestPath: string): Promise<Step> {
  const now = nowMs(scope.now);
  const l = await loadRequest(scope, requestPath);
  const r = l.request;
  if (r.state !== 'pending' && r.state !== 'awaiting_worker') return 'skipped';
  if (!isLive(Date.parse(r.expiresAt), now)) {
    const { env, person, requestPath: path, request } = l;
    await endRequest({
      scope,
      env,
      person,
      requestPath: path,
      request,
      actorId: SYSTEM,
      state: 'expired',
      endReason: null,
      now,
      toState: 'open',
    });
    return 'expired';
  }
  if (r.state !== 'pending' || r.reminderSent || now < Date.parse(r.reminderAt)) return 'skipped';
  const done = { ...r, reminderSent: true, version: r.version + 1 };
  scope.tx.set(requestPath, done);
  await trailRequest(scope, l.env.ref.orgId, {
    actorId: SYSTEM,
    name: 'reminder',
    requestPath,
    request: done,
  });
  return 'reminded';
}

export type SweepCursor = Partial<Record<'pending' | 'awaiting_worker', string>>;

function checkPage(options: { after?: SweepCursor; limit?: number }) {
  const limit = options.limit ?? MAX_PENDING_PAGE;
  const after = Object.values(options.after ?? {});
  const ok =
    Number.isSafeInteger(limit) && limit >= 1 && limit <= MAX_PENDING_PAGE && after.every(isId);
  if (!ok) throw invalidInput('The sweep page is not valid.');
  return limit;
}

/**
 * The expiry job (run every 5 minutes, per unit): every open request at or past its expiry becomes
 * `expired`, its slot reopens (a kept admin-move assignment is released with `hours_limit`, never as
 * a drop) and the worker and coordinator get events, so a request never expires silently
 * (R-HRS-052). Halfway to expiry the coordinator's reminder is sent once. Each request is handled in
 * its own transaction and a repeat changes nothing twice. One bounded page of each state per call;
 * `next` continues where a full page stopped, and is null when nothing is left.
 */
// @rule R-HRS-052, R-HRS-060
export async function sweepOverCapRequests(
  unitPath: string,
  runtime: BookingRuntime,
  options: { readonly after?: SweepCursor; readonly limit?: number } = {},
): Promise<SweepOutcome> {
  parseUnitPath(unitPath);
  const limit = checkPage(options);
  const counts = { expired: 0, reminded: 0, skipped: 0 };
  const next: Record<string, string> = {};
  const failed: SweepFailure[] = [];
  for (const state of SWEEP_STATES) {
    const afterId = options.after?.[state as 'pending'];
    const page = await withRetry(runtime, (scope) =>
      scope.tx.listPage<unknown>(requestsOf(unitPath), {
        where: { field: 'state', equals: state },
        limit,
        ...(afterId === undefined ? {} : { afterId }),
      }),
    );
    for (const row of page) {
      const path = requestPathOf(unitPath, row.id);
      try {
        counts[await withRetry(runtime, (scope) => sweepOne(scope, path))] += 1;
      } catch (error) {
        // One request that cannot be handled never stops the others (R-HRS-060).
        failed.push({ path, code: String((error as { code?: unknown }).code ?? 'ERROR') });
      }
    }
    const last = page[page.length - 1];
    if (page.length === limit && last !== undefined) next[state] = last.id;
  }
  const more = Object.keys(next).length > 0;
  return { expired: counts.expired, reminded: counts.reminded, failed, next: more ? next : null };
}
