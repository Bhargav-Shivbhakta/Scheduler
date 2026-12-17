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

/** One of a fixed list of codes; anything else (free text included) throws. */
export function requireOneOf<T extends string>(list: readonly T[], v: unknown, what: string): T {
  if (typeof v !== 'string' || !(list as readonly string[]).includes(v))
    throw invalidInput(`The ${what} is not one of the accepted codes.`);
  return v as T;
}

/** The clock's current instant (epoch ms); an invalid clock throws, it is never defaulted. */
export function nowMs(now: unknown): number {
  const at: unknown = typeof now === 'function' ? now() : undefined;
  if (!(at instanceof Date) || Number.isNaN(at.getTime()))
    throw invalidInput('A valid clock is required.');
  return at.getTime();
}

/** A UTC instant like `2027-03-10T18:00:00.000Z`; returns epoch milliseconds, or undefined. */
export function instantOf(v: unknown): number | undefined {
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN;
  return Number.isNaN(ms) || new Date(ms).toISOString() !== v ? undefined : ms;
}

export const iso = (ms: number): string => new Date(ms).toISOString();

/** A plain object (not null, not an array) as a record. */
export function asRecord(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}
