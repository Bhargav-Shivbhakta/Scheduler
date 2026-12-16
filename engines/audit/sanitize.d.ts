import type { FieldAllowList } from './ports';
/**
 * Stems that never appear in any key of an audit entry or an event, at any depth (T-22). A key
 * is normalised (lower case, `_` and `-` removed) and refused when it CONTAINS a stem, so
 * `checkInCode`, `accessToken`, `grades` and `visaStatus` are caught as well as `code`.
 */
export declare const DENIED_STEMS: readonly string[];
/** Allow-list for entries that carry no `before` or `after` at all (read logs). */
export declare const denyAllFields: FieldAllowList;
export declare const MAX_DEPTH = 6;
export declare const MAX_NODES = 500;
export declare const MAX_KEY = 128;
export declare const MAX_DOC_BYTES = 65536;
export declare const MAX_STRING = 1000;
/**
 * Copies an object's own enumerable fields ONCE (each getter runs once), so what is validated
 * is exactly what is stored. Returns undefined when the value is not an object or is an array.
 */
export declare function copyOwn(value: unknown): Record<string, unknown> | undefined;
/** Refuses a document whose JSON form is over 64 KB. */
export declare function requireSmall(data: object): void;
/**
 * Validates and copies a `before`, `after` or event payload: a plain object of strings, finite
 * numbers, booleans, null, arrays and nested objects. Every key path (array positions are not
 * part of the path, e.g. `roles`, `address.city`) must pass `allow`, and no key may be in the
 * deny-list. Anything else throws INVALID_INPUT.
 */
export declare function cleanSnapshot(value: unknown, what: string, allow: FieldAllowList): Record<string, unknown>;
