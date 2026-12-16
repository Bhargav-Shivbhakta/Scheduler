import { invalidInput } from './errors';
import { requireId, requireInstant, unitOfTarget } from './paths';
import type { FieldAllowList } from './ports';
import { cleanSnapshot } from './sanitize';

const ACTION = /^[a-z][A-Za-z0-9_]{0,31}(?:\.[a-z][A-Za-z0-9_]{0,31}){0,5}$/;
export const MAX_REASON = 500;
const ENTRY_KEYS = new Set(['actorId', 'action', 'target', 'before', 'after', 'at', 'reason']);
const EVENT_KEYS = new Set(['type', 'payload', 'at']);

/** What `record` writes. Times are ISO-8601 UTC strings; actions are dotted, e.g. `slot.claimed`. */
export interface AuditEntry {
  readonly actorId: string;
  readonly action: string;
  /** Full path of the changed or read record, inside the actor's organization. */
  readonly target: string;
  readonly before?: Readonly<Record<string, unknown>>;
  readonly after?: Readonly<Record<string, unknown>>;
  readonly at: string;
  readonly reason?: string;
}

/** What `emit` writes to `orgs/{o}/domainEvents/{id}`. */
export interface DomainEvent {
  /** Dotted name, e.g. `slot.claimed`. */
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly at: string;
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

function optionalSnapshot(raw: unknown, what: string, allow: FieldAllowList) {
  return raw === undefined ? undefined : cleanSnapshot(raw, what, allow);
}

function optionalReason(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > MAX_REASON)
    throw invalidInput(`The reason must be 1 to ${MAX_REASON} characters.`);
  return raw;
}

/** Validates an entry (fail closed) and returns the document to store, with its `unitId`. */
export function cleanEntry(
  orgId: string,
  raw: unknown,
  allow: FieldAllowList,
): Record<string, unknown> {
  const entry = asObject(raw, 'audit entry', ENTRY_KEYS);
  const data: Record<string, unknown> = {
    actorId: requireId(entry.actorId, 'actor'),
    action: requireDotted(entry.action, 'action'),
    target: entry.target,
    unitId: unitOfTarget(orgId, entry.target),
    at: requireInstant(entry.at, 'time'),
  };
  const before = optionalSnapshot(entry.before, 'before value', allow);
  const after = optionalSnapshot(entry.after, 'after value', allow);
  const reason = optionalReason(entry.reason);
  if (before !== undefined) data.before = before;
  if (after !== undefined) data.after = after;
  if (reason !== undefined) data.reason = reason;
  return data;
}

/** Validates an event (fail closed): the payload may not hold any deny-listed key. */
export function cleanEvent(raw: unknown): Record<string, unknown> {
  const event = asObject(raw, 'event', EVENT_KEYS);
  return {
    type: requireDotted(event.type, 'event type'),
    payload: cleanSnapshot(event.payload, 'event payload', () => true),
    at: requireInstant(event.at, 'time'),
  };
}
