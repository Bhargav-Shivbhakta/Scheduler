import {
  confirmOverCap,
  decideOverCap,
  getOverCapRequest,
  listOverCapRequests,
  requestOverCap,
  sweepOverCapRequests,
  unwrapRead,
  withdrawOverCap,
} from '@scheduler/engine-booking';
import type { SweepCursor } from '@scheduler/engine-booking';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import type { BookingRuntimes } from './booking-handlers';

/** Every over-20 callable has the same shape: one path, then the engine's own (strictly parsed) input. */
function split(data: unknown, key: string): { path: string; rest: Record<string, unknown> } {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const { [key]: path, ...rest } = (ok ? data : {}) as Record<string, unknown>;
  if (typeof path !== 'string') throw new Error('The request is not valid.');
  return { path, rest };
}

const session = (rawToken: unknown, rt: BookingRuntimes): Promise<Ctx> =>
  rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));

/** `overcap.request`: step one answers NEEDS_HOUR_REASON with the numbers, step two holds the slot. */
export async function overCapRequest(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path, rest } = split(data, 'eventPath');
  return requestOverCap(await session(rawToken, rt), path, rest, rt.booking);
}

/** `overcap.confirm`: the worker's Keep (admin move) or reconfirmation. */
export async function overCapConfirm(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path, rest } = split(data, 'requestPath');
  return confirmOverCap(await session(rawToken, rt), path, rest, rt.booking);
}

/** `overcap.withdraw`: the worker takes a request back (or releases a kept slot). */
export async function overCapWithdraw(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path, rest } = split(data, 'requestPath');
  if (Object.keys(rest).length > 0) throw new Error('The request is not valid.');
  return withdrawOverCap(await session(rawToken, rt), path, rt.booking);
}

/** `overcap.decide`: a unit admin approves or declines, naming the version they saw. */
export async function overCapDecide(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path, rest } = split(data, 'requestPath');
  const keys = Object.keys(rest);
  if (keys.length !== 2 || !keys.includes('decision') || !keys.includes('version'))
    throw new Error('The request is not valid.');
  const ctx = await session(rawToken, rt);
  return decideOverCap(ctx, path, rest['decision'], rest['version'] as number, rt.booking);
}

/** `overcap.get`: one audited read. */
export async function overCapGet(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path, rest } = split(data, 'requestPath');
  if (Object.keys(rest).length > 0) throw new Error('The request is not valid.');
  const ctx = await session(rawToken, rt);
  return unwrapRead(await rt.booking.transact((deps) => getOverCapRequest(ctx, path, deps)));
}

/** `overcap.list`: a unit admin's audited, paged read of one unit. */
export async function overCapList(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path, rest } = split(data, 'unitPath');
  const ctx = await session(rawToken, rt);
  return unwrapRead(
    await rt.booking.transact((deps) => listOverCapRequests(ctx, path, rest, deps)),
  );
}

/** The units that have open requests; the real one is a collection-group query. */
export interface OverCapSource {
  unitsWithOpenRequests(): Promise<readonly string[]>;
}

/** Runs every 5 minutes: expires requests at their time and sends the halfway reminder (R-HRS-052). */
export async function sweepOverCap(source: OverCapSource, rt: BookingRuntimes['booking']) {
  let expired = 0;
  let reminded = 0;
  for (const unitPath of await source.unitsWithOpenRequests()) {
    let after: SweepCursor | undefined;
    do {
      const out = await sweepOverCapRequests(unitPath, rt, after === undefined ? {} : { after });
      expired += out.expired;
      reminded += out.reminded;
      after = out.next ?? undefined;
    } while (after !== undefined);
  }
  return { expired, reminded };
}
