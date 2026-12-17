import { invalidInput } from './errors';

const EVENT =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/events\/([A-Za-z0-9_-]{1,48})$/;
const CHECKIN =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/checkins\/([A-Za-z0-9_-]{3,113})$/;

export interface EventRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly eventId: string;
}

function match(re: RegExp, path: unknown, what: string): string[] {
  const m = typeof path === 'string' ? re.exec(path) : null;
  if (!m || m.slice(1).some((p) => p === '__proto__'))
    throw invalidInput(`The ${what} path is not valid.`);
  return m.slice(1);
}

export function parseEventPath(path: unknown): EventRef {
  const [orgId, unitId, eventId] = match(EVENT, path, 'event') as [string, string, string];
  return { orgId, unitId, eventId };
}

/** The check-in path as `{ orgId, unitId, id }` where `id` is the `{eventId}_{personId}` ID. */
export function parseCheckinPath(path: unknown): { orgId: string; unitId: string; id: string } {
  const [orgId, unitId, id] = match(CHECKIN, path, 'check-in') as [string, string, string];
  return { orgId, unitId, id };
}

export const unitPathOf = (r: Pick<EventRef, 'orgId' | 'unitId'>): string =>
  `orgs/${r.orgId}/units/${r.unitId}`;
export const checkinPathOf = (r: EventRef, personId: string): string =>
  `${unitPathOf(r)}/checkins/${r.eventId}_${personId}`;
export const checkinsOf = (unitPath: string): string => `${unitPath}/checkins`;
export const policyPathOf = (r: Pick<EventRef, 'orgId' | 'unitId'>): string =>
  `${unitPathOf(r)}/policies/current`;
export const rateLimitPathOf = (orgId: string, personId: string): string =>
  `orgs/${orgId}/rateLimits/${personId}_checkin`;
