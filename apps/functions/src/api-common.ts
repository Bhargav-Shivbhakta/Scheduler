import { BookingError } from '@scheduler/engine-booking';
import type { BookingRuntime, EligibilityReader } from '@scheduler/engine-booking';
import { IdentityError } from '@scheduler/engine-identity';
import { sessionWithTrialOff } from './trial-features';
import type { Ctx } from '@scheduler/engine-identity';
import type { BookingRuntimes } from './booking-handlers';

/** One page of documents from a bounded query: the ID and the stored data. */
export type Rows = readonly { readonly id: string; readonly data: unknown }[];

/** The two queries the read callables need beyond path reads; each is bounded and indexed. */
export interface ApiQueries {
  /** Locked events of one unit starting in [fromIso, toIso], soonest first, at most `limit`. */
  lockedEvents(unitPath: string, fromIso: string, toIso: string, limit: number): Promise<Rows>;
  /** The person's own over-20 requests in one unit, at most `limit`. */
  ownRequests(unitPath: string, pid: string, limit: number): Promise<Rows>;
  /** The first `limit` documents of one collection, read with the limit applied (checklist 23). */
  firstDocs(collectionPath: string, limit: number): Promise<Rows>;
  /** Events of one unit that name `pid` among their hosts and start in [fromIso, toIso], soonest first (then by ID), at most `limit` (T2-019). */
  hostedEvents(
    unitPath: string,
    pid: string,
    fromIso: string,
    toIso: string,
    limit: number,
  ): Promise<Rows>;
  /** Offerings of one unit that name `pid` among their hosts, at most `limit` (T2-019). */
  hostedOfferings(unitPath: string, pid: string, limit: number): Promise<Rows>;
}

export interface ApiRuntimes extends BookingRuntimes {
  readonly queries: ApiQueries;
  /** Plain reads (no transaction) with the membership lookup Rules' eligibility needs. */
  readonly view: <T>(fn: (r: EligibilityReader) => Promise<T>) => Promise<T>;
}

/** Fixed sentence, never the raw problem (checklist 41). */
export const invalid = (): IdentityError =>
  new IdentityError('INVALID_INPUT', 'The request is not valid.');

export const session = (rawToken: unknown, rt: ApiRuntimes): Promise<Ctx> =>
  rt.identity.transact((deps) => sessionWithTrialOff(rawToken, deps));

export const MAX_BODY_BYTES = 8192;

/**
 * The request as one plain copy, read once (a getter cannot make what is checked differ from
 * what is stored, checklist 3), at most 8 KB, with exactly the required fields plus any of the
 * optional ones and nothing else (checklist 1).
 */
export function readInput(
  data: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): Record<string, unknown> {
  let copy: unknown;
  try {
    const text = JSON.stringify(data ?? null);
    if (text === undefined || text.length > MAX_BODY_BYTES) throw invalid();
    copy = JSON.parse(text);
  } catch {
    throw invalid();
  }
  const ok = typeof copy === 'object' && copy !== null && !Array.isArray(copy);
  const record = ok ? (copy as Record<string, unknown>) : {};
  const keys = Object.keys(record);
  const bad =
    !ok ||
    keys.some((k) => !required.includes(k) && !optional.includes(k)) ||
    required.some((k) => record[k] === undefined);
  if (bad) throw invalid();
  return record;
}

export const text = (v: unknown): string => {
  if (typeof v !== 'string') throw invalid();
  return v;
};

export const READ_LIMIT = 60;
export const READ_WINDOW_MS = 60_000;

interface CounterTx {
  get<T>(path: string): Promise<T | undefined>;
  set(path: string, data: object): void;
}

/** The server-only read-rate document of one person. */
export const readRatePath = (ctx: Pick<Ctx, 'orgId' | 'pid'>): string =>
  `orgs/${ctx.orgId}/people/${ctx.pid}/readRate/current`;

/**
 * Counts one read in the person's own server-only document inside a transaction: the 61st inside
 * the window is RATE_LIMITED with the wait. A bad record fails closed.
 */
export async function countRead(tx: CounterTx, ctx: Ctx, now: number): Promise<void> {
  const path = readRatePath(ctx);
  const raw = await tx.get<{ attempts?: unknown }>(path);
  const list = raw?.attempts;
  const ok = raw === undefined || (Array.isArray(list) && list.every(Number.isSafeInteger));
  if (!ok) throw new BookingError('RECORD_INVALID', 'The stored read record is not valid.');
  const recent = ((list ?? []) as number[]).filter((t) => now - t < READ_WINDOW_MS);
  const oldest = recent[0] ?? now;
  if (recent.length >= READ_LIMIT)
    throw new BookingError('RATE_LIMITED', 'Too many requests. Wait a moment.', undefined, {
      retryAfterMs: Math.max(1000, READ_WINDOW_MS - (now - oldest)),
    });
  tx.set(path, { attempts: [...recent, now], updatedAt: new Date(now).toISOString() });
}

/**
 * Read callables allow 60 a minute per person (R-API-011), counted in the person's own server-only
 * document; contention becomes BUSY_RETRY.
 */
// @rule R-API-011
export async function takeRead(ctx: Ctx, rt: BookingRuntime): Promise<void> {
  try {
    await rt.transact((scope) => countRead(scope.tx, ctx, scope.now().getTime()));
  } catch (error) {
    if (rt.isContention(error)) throw new BookingError('BUSY_RETRY', 'Try again in a moment.');
    throw error;
  }
}

/** Starts a read callable: who is calling, then the per-person rate limit. */
export async function startRead(rawToken: unknown, rt: ApiRuntimes): Promise<Ctx> {
  const ctx = await session(rawToken, rt);
  await takeRead(ctx, rt.booking);
  return ctx;
}

/**
 * Starts a host read (T2-019): the session first (a trial org needs the current notice), a
 * records-only session refused, then the read-rate limit; the input is checked after.
 */
// @rule R-API-060
export async function startHostRead(rawToken: unknown, rt: ApiRuntimes): Promise<Ctx> {
  const ctx = await session(rawToken, rt);
  if (ctx.recordsOnly === true)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  await takeRead(ctx, rt.booking);
  return ctx;
}

/** The units where the caller holds the host role. */
export const hostUnits = (ctx: Ctx): string[] =>
  Object.entries(ctx.units)
    .filter(([, roles]) => roles.includes('host'))
    .map(([id]) => id)
    .sort();

/** The worker units of the caller: only the units where they hold the worker role. */
export const workerUnits = (ctx: Ctx): string[] =>
  Object.entries(ctx.units)
    .filter(([, roles]) => roles.includes('worker'))
    .map(([id]) => id)
    .sort();
