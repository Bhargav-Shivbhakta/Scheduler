import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SEGMENT = /^[A-Za-z0-9_.-]{1,128}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}

export function requireId(value: unknown, what: string): string {
  if (!isId(value)) throw invalidInput(`The ${what} is not valid.`);
  return value;
}

/** An ISO-8601 UTC instant with milliseconds, e.g. `2026-01-05T10:00:00.000Z`, and a real date. */
export function requireInstant(value: unknown, what: string): string {
  const ok =
    typeof value === 'string' &&
    ISO_UTC.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString() === value;
  if (!ok) throw invalidInput(`The ${what} must be a UTC time like 2026-01-05T10:00:00.000Z.`);
  return value as string;
}

/**
 * Checks that `target` is a full path inside organization `orgId` (`orgs/{o}` or deeper, no empty, `.` or `..` segments) and returns the unit it sits in, or null.
 */
export function unitOfTarget(orgId: string, target: unknown): string | null {
  const parts = typeof target === 'string' && target.length <= 512 ? target.split('/') : [];
  const clean = parts.every((s) => SEGMENT.test(s) && s !== '.' && s !== '..');
  if (parts.length < 2 || !clean || parts[0] !== 'orgs' || parts[1] !== orgId)
    throw invalidInput('The target must be a full path inside your organization.');
  if (parts[2] !== 'units' || parts.length < 4) return null;
  return requireId(parts[3], 'unit in the target');
}

export const auditPath = (orgId: string, id: string): string => `orgs/${orgId}/audit/${id}`;
export const eventPath = (orgId: string, id: string): string => `orgs/${orgId}/domainEvents/${id}`;

/** A full path to one stored record: `orgs/{o}/...` with at least one more segment. */
export function requireFullPath(value: unknown, what: string): string {
  const parts = typeof value === 'string' && value.length <= 512 ? value.split('/') : [];
  const clean = parts.every((s) => SEGMENT.test(s) && s !== '.' && s !== '..');
  if (parts.length < 3 || !clean || parts[0] !== 'orgs' || !isId(parts[1]))
    throw invalidInput(`The ${what} must be a full path.`);
  return value as string;
}

export const consumerMarkPath = (orgId: string, consumer: string, eventId: string): string =>
  `orgs/${orgId}/consumerMarks/${consumer}/events/${eventId}`;
