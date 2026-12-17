import { AttendanceError } from '@scheduler/engine-attendance';
import type { CodeKeyPort } from '@scheduler/engine-attendance';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import type { BookingRuntimes } from './booking-handlers';

export interface AttendanceRuntimes extends BookingRuntimes {
  readonly keys: CodeKeyPort;
}

export function session(rawToken: unknown, rt: AttendanceRuntimes): Promise<Ctx> {
  return rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));
}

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
