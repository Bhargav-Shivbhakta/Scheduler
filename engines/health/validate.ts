import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const isId = (v: unknown): v is string =>
  typeof v === 'string' && ID.test(v) && v !== '__proto__';

export function requireId(v: unknown, what: string): string {
  if (!isId(v)) throw invalidInput(`The ${what} is not valid.`);
  return v;
}

export function asRecord(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}

export function requireInt(v: unknown, what: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max)
    throw invalidInput(`The ${what} must be a whole number from ${min} to ${max}.`);
  return v;
}

/** A calendar date `YYYY-MM-DD` that exists. */
export function requireDate(v: unknown, what: string): string {
  const ok =
    typeof v === 'string' &&
    DATE.test(v) &&
    new Date(`${v}T00:00:00.000Z`).toISOString().startsWith(v);
  if (!ok) throw invalidInput(`The ${what} must be a date like 2027-01-05.`);
  return v as string;
}

/** The clock's current instant (epoch ms); an invalid clock throws, it is never defaulted. */
export function nowMs(now: unknown): number {
  const at: unknown = typeof now === 'function' ? now() : undefined;
  if (!(at instanceof Date) || Number.isNaN(at.getTime()))
    throw invalidInput('A valid clock is required.');
  return at.getTime();
}

const ORG = /^orgs\/([A-Za-z0-9_-]{1,64})$/;
const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;

export function parseOrgPath(path: unknown): string {
  const m = typeof path === 'string' ? ORG.exec(path) : null;
  if (!m || m[1] === '__proto__') throw invalidInput('The organization path is not valid.');
  return m[1] as string;
}

export function parseUnitPath(path: unknown): { orgId: string; unitId: string } {
  const m = typeof path === 'string' ? UNIT.exec(path) : null;
  if (!m || m[1] === '__proto__' || m[2] === '__proto__')
    throw invalidInput('The unit path is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string };
}
