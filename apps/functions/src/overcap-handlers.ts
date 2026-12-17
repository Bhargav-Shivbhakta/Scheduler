import {
  confirmOverCap,
  decideOverCap,
  getOverCapRequest,
  listOverCapRequests,
  requestOverCap,
  setOverCapSwitch,
  sweepOverCapRequests,
  unwrapRead,
  withdrawOverCap,
} from '@scheduler/engine-booking';
import type { SweepCursor } from '@scheduler/engine-booking';
import { refuseInTrial, resolvePlatformOwner } from '@scheduler/engine-identity';
import type { Ctx, OrgDoc } from '@scheduler/engine-identity';
import { sessionWithTrialOff } from './trial-features';
import type { BookingRuntimes } from './booking-handlers';

/** Every over-20 callable has the same shape: one path, then the engine's own (strictly parsed) input. */
function split(data: unknown, key: string): { path: string; rest: Record<string, unknown> } {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const { [key]: path, ...rest } = (ok ? data : {}) as Record<string, unknown>;
  if (typeof path !== 'string') throw new Error('The request is not valid.');
  return { path, rest };
}

const session = (rawToken: unknown, rt: BookingRuntimes): Promise<Ctx> =>
  rt.identity.transact((deps) => sessionWithTrialOff(rawToken, deps, 'overCap'));

/** `overcap.switch`: platform owner only, on the university's written instruction (R-HRS-055). */
export async function overCapSwitch(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const { path: orgId, rest } = split(data, 'orgId');
  const owner = await rt.identity.transact(async (deps) => {
    const org = await deps.tx.get<OrgDoc>(`orgs/${orgId}`);
    refuseInTrial(org, 'overCap');
    return resolvePlatformOwner(rawToken, deps);
  });
  return setOverCapSwitch(owner, orgId, rest, rt.booking);
}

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

/** The units that have open requests, in a stable order, however many there are. */
export interface OverCapSource {
  unitsWithOpenRequests(): AsyncIterable<string>;
}

export type SweepLog = (message: string, detail: Record<string, string>) => void;
const defaultLog: SweepLog = (message, detail) => console.error(message, detail);

export interface SweepSummary {
  readonly expired: number;
  readonly reminded: number;
  readonly failedRequests: number;
  readonly failedUnits: number;
}

/** One unit, every page of it; the failures of single requests are logged, never fatal. */
async function sweepUnit(unitPath: string, rt: BookingRuntimes['booking'], log: SweepLog) {
  const sum = { expired: 0, reminded: 0, failed: 0 };
  let after: SweepCursor | undefined;
  do {
    const out = await sweepOverCapRequests(unitPath, rt, after === undefined ? {} : { after });
    sum.expired += out.expired;
    sum.reminded += out.reminded;
    for (const f of out.failed)
      log('over-20 sweep: request failed', { path: f.path, error: f.code });
    sum.failed += out.failed.length;
    after = out.next ?? undefined;
  } while (after !== undefined);
  return sum;
}

/**
 * Runs every 5 minutes: expires requests at their time and sends the halfway reminder (R-HRS-060).
 * A request or a unit that fails is logged and skipped; the rest are still handled.
 */
// @rule R-HRS-060
export async function sweepOverCap(
  source: OverCapSource,
  rt: BookingRuntimes['booking'],
  log: SweepLog = defaultLog,
): Promise<SweepSummary> {
  const total = { expired: 0, reminded: 0, failedRequests: 0, failedUnits: 0 };
  for await (const unitPath of source.unitsWithOpenRequests()) {
    try {
      const one = await sweepUnit(unitPath, rt, log);
      total.expired += one.expired;
      total.reminded += one.reminded;
      total.failedRequests += one.failed;
    } catch (error) {
      total.failedUnits += 1;
      const code = String((error as { code?: unknown }).code ?? 'ERROR');
      log('over-20 sweep: unit failed', { path: unitPath, error: code });
    }
  }
  return total;
}
