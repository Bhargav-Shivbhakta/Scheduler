import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** An ID of 1 to 64 safe characters; `__proto__` is refused so IDs can be object keys. */
export function isId(v: unknown): v is string {
  return typeof v === 'string' && ID.test(v) && v !== '__proto__';
}

export function requireId(v: unknown, what: string): string {
  if (!isId(v)) throw invalidInput(`The ${what} is not valid.`);
  return v;
}

/** A whole number in `[min, max]`; NaN, fractions, strings and out-of-range values throw. */
export function requireCount(v: unknown, what: string, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max)
    throw invalidInput(`The ${what} must be a whole number from ${min} to ${max}.`);
  return v;
}

/** A UTC instant like `2027-03-10T18:00:00.000Z`; returns epoch milliseconds. */
export function requireInstant(v: unknown, what: string): number {
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString() !== v)
    throw invalidInput(`The ${what} must be a UTC time like 2027-03-10T18:00:00.000Z.`);
  return ms;
}

/** The clock's current instant (epoch ms); an invalid clock throws, it is never defaulted. */
export function nowMs(now: unknown): number {
  const at: unknown = typeof now === 'function' ? now() : undefined;
  if (!(at instanceof Date) || Number.isNaN(at.getTime()))
    throw invalidInput('A valid clock is required.');
  return at.getTime();
}

export const iso = (ms: number): string => new Date(ms).toISOString();

/** A plain object (not null, not an array) as a record. */
export function asRecord(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}
