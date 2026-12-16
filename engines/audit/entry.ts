import { invalidInput } from './errors';
import { requireId, unitOfTarget } from './paths';
import type { FieldAllowList } from './ports';
import { cleanSnapshot } from './sanitize';

import { cleanDisclosure, cleanIdList, type Disclosure } from './disclosure';

const ACTION = /^[a-z][A-Za-z0-9_]{0,31}(?:\.[a-z][A-Za-z0-9_]{0,31}){0,5}$/;
export const MAX_REASON = 500;
export const MAX_ENTRY_SUBJECTS = 10;
export const MAX_ENTRY_CATEGORIES = 10;
const READ_ACTION = 'read';
const ENTRY_KEYS = new Set([
  'actorId',
  'action',
  'target',
  'before',
  'after',
  'reason',
  'subjectIds',
  'categories',
  'disclosure',
]);
const EVENT_KEYS = new Set(['type', 'payload']);

/**
 * What `record` writes. There is no `at`: the time is always the server clock (R-SEC-047), and an
 * input that carries one is refused. Actions are dotted, e.g. `slot.claimed`. The action `read`
 * is reserved for disclosure records and needs `disclosure`; no other action may carry it.
 */
export interface AuditEntry {
  readonly actorId: string;
  readonly action: string;
  /** Full path of the changed or read record, inside the actor's organization. */
  readonly target: string;
  readonly before?: Readonly<Record<string, unknown>>;
  readonly after?: Readonly<Record<string, unknown>>;
  readonly reason?: string;
  /** Person IDs the change concerns (at most 10), so disclosures can be found by person. */
  readonly subjectIds?: readonly string[];
  /** Retention categories of the records this entry describes (at most 10) (R-PRV-026). */
  readonly categories?: readonly string[];
  readonly disclosure?: Disclosure;
}

/** What `emit` writes to `orgs/{o}/domainEvents/{id}`; the time is the server clock. */
export interface DomainEvent {
  /** Dotted name, e.g. `slot.claimed`. */
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

/** The server clock as an ISO-8601 UTC string; an invalid clock throws. */
export function serverInstant(now: unknown): string {
  if (typeof now !== 'function') throw invalidInput('A clock is required.');
  const at: unknown = now();
  if (!(at instanceof Date) || Number.isNaN(at.getTime()))
    throw invalidInput('The clock returned an invalid time.');
  return at.toISOString();
}

function asObject(
  value: unknown,
  what: string,
  allowed: ReadonlySet<string>,
): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw invalidInput(`The ${what} must be an object.`);
  if (Object.keys(value).some((k) => !allowed.has(k)))
    throw invalidInput(`The ${what} has a field that is not accepted.`);
  return value as Record<string, unknown>;
}

export function requireDotted(value: unknown, what: string): string {
  if (typeof value !== 'string' || !ACTION.test(value))
    throw invalidInput(`The ${what} must be a dotted name like slot.claimed.`);
  return value;
}

function optional<T>(raw: unknown, clean: (v: unknown) => T): T | undefined {
  return raw === undefined ? undefined : clean(raw);
}

function optionalReason(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > MAX_REASON)
    throw invalidInput(`The reason must be 1 to ${MAX_REASON} characters.`);
  return raw;
}

/** The fields of a change entry; each is left out when the input has none. */
function changeFields(entry: Record<string, unknown>, allow: FieldAllowList) {
  const parts = {
    before: optional(entry.before, (v) => cleanSnapshot(v, 'before value', allow)),
    after: optional(entry.after, (v) => cleanSnapshot(v, 'after value', allow)),
    reason: optional(entry.reason, optionalReason),
    subjectIds: optional(entry.subjectIds, (v) =>
      cleanIdList(v, 'subjects', 1, MAX_ENTRY_SUBJECTS),
    ),
    categories: optional(entry.categories, (v) =>
      cleanIdList(v, 'categories', 1, MAX_ENTRY_CATEGORIES),
    ),
  };
  return Object.fromEntries(Object.entries(parts).filter(([, v]) => v !== undefined));
}

/** The fields of a read entry: the disclosure, flat, and nothing else. */
function readFields(entry: Record<string, unknown>): Record<string, unknown> {
  const others = ['before', 'after', 'reason', 'subjectIds', 'categories'];
  if (others.some((k) => entry[k] !== undefined))
    throw invalidInput('A read entry holds only its disclosure.');
  return { ...cleanDisclosure(entry.disclosure) };
}

/** Validates an entry (fail closed) and returns the document to store; `at` is the server time. */
export function cleanEntry(
  orgId: string,
  raw: unknown,
  allow: FieldAllowList,
  at: string,
): Record<string, unknown> {
  const entry = asObject(raw, 'audit entry', ENTRY_KEYS);
  const action = requireDotted(entry.action, 'action');
  const isRead = action === READ_ACTION;
  if (isRead !== (entry.disclosure !== undefined))
    throw invalidInput('A read entry needs a disclosure, and no other entry may have one.');
  return {
    actorId: requireId(entry.actorId, 'actor'),
    action,
    target: entry.target,
    unitId: unitOfTarget(orgId, entry.target),
    at,
    ...(isRead ? readFields(entry) : changeFields(entry, allow)),
  };
}

/** Validates an event (fail closed): payload keys pass the allow-list and the deny-list. */
export function cleanEvent(
  raw: unknown,
  allow: FieldAllowList,
  at: string,
): Record<string, unknown> {
  const event = asObject(raw, 'event', EVENT_KEYS);
  return {
    type: requireDotted(event.type, 'event type'),
    payload: cleanSnapshot(event.payload, 'event payload', allow),
    at,
  };
}
