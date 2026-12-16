import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const KIND = /^[a-z][a-z0-9_]{0,31}$/;
export const MAX_LOCATIONS = 10;
export const MAX_EXTRA_SLOTS = 20;
export const MAX_EVENT_MINUTES = 1440;

/** A plain object whose keys are all in `allowed`; anything else (array, null, extra key) throws. */
export function exactKeys(data: unknown, allowed: readonly string[], what: string) {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  if (!ok) throw invalidInput(`The ${what} must be an object.`);
  const copy: Record<string, unknown> = Object.fromEntries(Object.entries(data));
  if (Object.keys(copy).some((k) => !allowed.includes(k)))
    throw invalidInput(`The ${what} has a field that is not accepted.`);
  return copy;
}

export function requireId(v: unknown, what: string): string {
  if (typeof v !== 'string' || !ID.test(v)) throw invalidInput(`The ${what} is not valid.`);
  return v;
}

/** A UTC instant like `2027-03-10T18:00:00.000Z`; returns epoch milliseconds. */
export function requireInstant(v: unknown, what: string): number {
  const ms = typeof v === 'string' ? Date.parse(v) : Number.NaN;
  if (Number.isNaN(ms) || new Date(ms).toISOString() !== v)
    throw invalidInput(`The ${what} must be a UTC time like 2027-03-10T18:00:00.000Z.`);
  return ms;
}

// @rule R-EXM-029
export function requireCount(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max)
    throw invalidInput(`The ${what} must be a whole number from ${min} to ${max}.`);
  return v;
}

export function requireFlag(v: unknown, what: string): boolean {
  if (typeof v !== 'boolean') throw invalidInput(`The ${what} must be true or false.`);
  return v;
}

export function requireKind(v: unknown): string {
  if (typeof v !== 'string' || !KIND.test(v)) throw invalidInput('The kind is not valid.');
  return v;
}

/** One to MAX_LOCATIONS distinct location IDs. */
// @rule R-EXM-029
export function requireLocations(v: unknown): string[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_LOCATIONS)
    throw invalidInput(`Choose 1 to ${MAX_LOCATIONS} locations.`);
  const ids = v.map((x: unknown) => requireId(x, 'location'));
  if (new Set(ids).size !== ids.length) throw invalidInput('A location is listed twice.');
  return ids;
}

/** The expected record version of an optimistic update. */
export function requireVersion(v: unknown): number {
  return requireCount(v, 'version', 1, Number.MAX_SAFE_INTEGER);
}

/** An event must end after it starts and last at most one day. */
// @rule R-EXM-029
export function requireSpan(startsAt: number, endsAt: number): void {
  const minutes = (endsAt - startsAt) / 60_000;
  if (!(minutes > 0) || minutes > MAX_EVENT_MINUTES)
    throw invalidInput('An event must end after it starts and last at most 24 hours.');
}

export const iso = (ms: number): string => new Date(ms).toISOString();
