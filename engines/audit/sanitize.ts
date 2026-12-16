import { invalidInput } from './errors';
import type { FieldAllowList } from './ports';

/**
 * Stems that never appear in any key of an audit entry or an event, at any depth (T-22). A key
 * is normalised (lower case, `_` and `-` removed) and refused when it CONTAINS a stem, so
 * `checkInCode`, `accessToken`, `grades` and `visaStatus` are caught as well as `code`.
 */
export const DENIED_STEMS: readonly string[] = [
  'code',
  'token',
  'secret',
  'hmac',
  'password',
  'employeeid',
  'student',
  'grade',
  'visa',
  'immigration',
  'disability',
  'accommodation',
  'medical',
  'diagnosis',
];

/** Allow-list for entries that carry no `before` or `after` at all (read logs). */
export const denyAllFields: FieldAllowList = () => false;

export const MAX_DEPTH = 6;
export const MAX_NODES = 500;
export const MAX_KEY = 128;
export const MAX_DOC_BYTES = 65_536;
export const MAX_STRING = 1000;

interface Walk {
  readonly what: string;
  readonly allow: FieldAllowList;
  nodes: number;
}

/**
 * Copies an object's own enumerable fields ONCE (each getter runs once), so what is validated
 * is exactly what is stored. Returns undefined when the value is not an object or is an array.
 */
export function copyOwn(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value));
}

/** Refuses a document whose JSON form is over 64 KB. */
export function requireSmall(data: object): void {
  if (new TextEncoder().encode(JSON.stringify(data)).length > MAX_DOC_BYTES)
    throw invalidInput('The record is too large.');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function checkKey(key: string, path: string, walk: Walk): void {
  const normal = key.toLowerCase().replace(/[_-]/g, '');
  if (DENIED_STEMS.some((stem) => normal.includes(stem)))
    throw invalidInput(`The ${walk.what} has a field that is never recorded.`);
  if (key.length > MAX_KEY)
    throw invalidInput(`The ${walk.what} has a field name that is too long.`);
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
