import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const EVENT =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/events\/([A-Za-z0-9_-]{1,48})$/;
const SLOT = /^(orgs\/[^/]+\/units\/[^/]+\/events\/[^/]+)\/slots\/[A-Za-z0-9_-]{1,16}$/;

/** An ID of 1 to 64 safe characters. `__proto__` is refused so IDs can be object keys. */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value) && value !== '__proto__';
}

export function requireId(value: unknown, what: string): string {
  if (!isId(value)) throw invalidInput(`The ${what} is not valid.`);
  return value;
}

export interface EventRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly eventId: string;
  readonly path: string;
}

/** Accepts an event path, or a slot path (its event is used). */
export function parseEventPath(path: unknown): EventRef {
  const text = typeof path === 'string' ? path : '';
  const slot = SLOT.exec(text);
  const m = EVENT.exec(slot ? (slot[1] as string) : text);
  if (!m || !isId(m[1]) || !isId(m[2]) || !isId(m[3]))
    throw invalidInput('The event path is not valid.');
  return {
    orgId: m[1],
    unitId: m[2],
    eventId: m[3],
    path: `orgs/${m[1]}/units/${m[2]}/events/${m[3]}`,
  };
}

export const outboxPathOf = (orgId: string, id: string): string => `orgs/${orgId}/outbox/${id}`;
export const jobPathOf = (orgId: string, id: string): string =>
  `orgs/${orgId}/notificationJobs/${id}`;
export const markPathOf = (orgId: string, id: string): string => `orgs/${orgId}/alertMarks/${id}`;
export const prefsPathOf = (orgId: string, pid: string): string =>
  `orgs/${orgId}/people/${pid}/prefs/notifications`;
export const feedPointerPathOf = (orgId: string, pid: string): string =>
  `orgs/${orgId}/people/${pid}/feed/current`;
export const feedPathOf = (orgId: string, hash: string): string =>
  `orgs/${orgId}/calendarFeeds/${hash}`;
export const settingsPathOf = (orgId: string): string =>
  `orgs/${orgId}/notificationSettings/current`;
export const profilePathOf = (orgId: string): string => `orgs/${orgId}/public/profile`;
export const devicePathOf = (orgId: string, pid: string, slot: string): string =>
  `orgs/${orgId}/people/${pid}/devices/${slot}`;
