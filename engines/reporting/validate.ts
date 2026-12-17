import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const WEEK = /^(\d{4})-W(\d{2})$/;

/** An ID of 1 to 64 safe characters; `__proto__` is refused so IDs can be object keys. */
export function isId(v: unknown): v is string {
  return typeof v === 'string' && ID.test(v) && v !== '__proto__';
}

export function requireId(v: unknown, what: string): string {
  if (!isId(v)) throw invalidInput(`The ${what} is not valid.`);
  return v;
}

/** A plain object (not null, not an array) as a record. */
export function asRecord(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}

/** A whole number from `min` to `max`; anything else (NaN, fraction, string) throws. */
export function requireInt(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max)
    throw invalidInput(`The ${what} must be a whole number from ${min} to ${max}.`);
  return v;
}

/** The clock's current instant (epoch ms); an invalid clock throws, it is never defaulted. */
export function nowMs(now: unknown): number {
  const at: unknown = typeof now === 'function' ? now() : undefined;
  if (!(at instanceof Date) || Number.isNaN(at.getTime()))
    throw invalidInput('A valid clock is required.');
  return at.getTime();
}

/** A UTC instant like `2027-03-10T18:00:00.000Z` as epoch ms, or undefined. */
export function instantOf(v: unknown): number | undefined {
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN;
  return Number.isNaN(ms) || new Date(ms).toISOString() !== v ? undefined : ms;
}

export const iso = (ms: number): string => new Date(ms).toISOString();

/** Weeks in an ISO year: 53 when 1 January is a Thursday, or a Wednesday in a leap year. */
export function weeksInYear(year: number): number {
  const jan1 = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return jan1 === 4 || (leap && jan1 === 3) ? 53 : 52;
}

/** `YYYY-Www` of an ISO week that exists (2027-W53 does not). */
export function requireWeekKey(v: unknown): string {
  const m = typeof v === 'string' ? WEEK.exec(v) : null;
  const week = m ? Number(m[2]) : 0;
  if (!m || week < 1 || week > weeksInYear(Number(m[1])))
    throw invalidInput('The week is not valid.');
  return v as string;
}

/** `YYYY-MM`. */
export function requireMonthKey(v: unknown): string {
  if (typeof v !== 'string' || !MONTH.test(v)) throw invalidInput('The month is not valid.');
  return v;
}
