import { invalidInput } from './errors';
import type { FieldAllowList } from './ports';

/**
 * Keys that never appear in an audit entry or an event, at any depth (R-PRV-014 spirit). Matched
 * case-insensitively with `_` and `-` ignored, so `Employee_ID` is caught as `employeeid`.
 */
export const DENIED_KEYS: ReadonlySet<string> = new Set([
  'code',
  'token',
  'secret',
  'hmac',
  'password',
  'employeeid',
  'studentname',
  'studentid',
  'grade',
]);

/** Allow-list for entries that carry no `before` or `after` at all (read logs). */
export const denyAllFields: FieldAllowList = () => false;

export const MAX_DEPTH = 6;
export const MAX_NODES = 500;
export const MAX_STRING = 1000;

interface Walk {
  readonly what: string;
  readonly allow: FieldAllowList;
  nodes: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function checkKey(key: string, path: string, walk: Walk): void {
  if (DENIED_KEYS.has(key.toLowerCase().replace(/[_-]/g, '')))
    throw invalidInput(`The ${walk.what} has a field that is never recorded.`);
  if (key === '__proto__' || walk.allow(path) !== true)
    throw invalidInput(`The ${walk.what} has a field that is not allowed.`);
}

function copyValue(value: unknown, path: string, depth: number, walk: Walk): unknown {
  if (++walk.nodes > MAX_NODES || depth > MAX_DEPTH)
    throw invalidInput(`The ${walk.what} is too large.`);
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.length <= MAX_STRING) return value;
  if (Array.isArray(value)) return value.map((v) => copyValue(v, path, depth + 1, walk));
  if (isPlainObject(value)) return copyObject(value, path, depth, walk);
  throw invalidInput(`The ${walk.what} has a value that cannot be stored.`);
}

function copyObject(
  value: Record<string, unknown>,
  parent: string,
  depth: number,
  walk: Walk,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value)) {
    const path = parent === '' ? key : `${parent}.${key}`;
    checkKey(key, path, walk);
    out[key] = copyValue(inner, path, depth + 1, walk);
  }
  return out;
}

/**
 * Validates and copies a `before`, `after` or event payload: a plain object of strings, finite
 * numbers, booleans, null, arrays and nested objects. Every key path (array positions are not
 * part of the path, e.g. `roles`, `address.city`) must pass `allow`, and no key may be in the
 * deny-list. Anything else throws INVALID_INPUT.
 */
// @rule R-PRV-023
export function cleanSnapshot(
  value: unknown,
  what: string,
  allow: FieldAllowList,
): Record<string, unknown> {
  if (!isPlainObject(value)) throw invalidInput(`The ${what} must be an object.`);
  return copyObject(value, '', 0, { what, allow, nodes: 0 });
}
