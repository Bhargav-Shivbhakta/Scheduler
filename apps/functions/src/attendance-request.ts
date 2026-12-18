import { AttendanceError } from '@scheduler/engine-attendance';
import type { CodeKeyPort } from '@scheduler/engine-attendance';
import { IdentityError, resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import type { BookingRuntimes } from './booking-handlers';

export interface AttendanceRuntimes extends BookingRuntimes {
  readonly keys: CodeKeyPort;
}

const resolve = (rawToken: unknown, rt: AttendanceRuntimes): Promise<Ctx> =>
  rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));

/** Every attendance callable but the two own-record contests refuses a records-only session. */
// @rule R-ACC-038
export async function session(rawToken: unknown, rt: AttendanceRuntimes): Promise<Ctx> {
  const ctx = await resolve(rawToken, rt);
  if (ctx.recordsOnly === true)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  return ctx;
}

/**
 * The one explicit allowance (T-82, R-ACC-038): in the 30 days after access ends a person may
 * still contest their OWN record (`contest`, `contestLate`). Both audit the request; nothing else
 * in attendance may use this session.
 */
// @rule R-ACC-038
export const ownRecordSession = resolve;

const invalid = () => new AttendanceError('INVALID_INPUT', 'The request is not valid.');

/** The request must carry exactly these fields, and nothing else. */
export function fields(data: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const record = ok ? (data as Record<string, unknown>) : {};
  const names = Object.keys(record);
  if (!ok || names.length !== keys.length || !keys.every((k) => names.includes(k))) throw invalid();
  return record;
}

export const text = (v: unknown): string => {
  if (typeof v !== 'string') throw invalid();
  return v;
};

export const deps = (rt: AttendanceRuntimes) => ({ runtime: rt.booking, keys: rt.keys });
