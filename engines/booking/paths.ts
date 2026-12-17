import { invalidInput } from './errors';
import { isId } from './validate';

const SLOT =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/events\/([A-Za-z0-9_-]{1,48})\/slots\/([A-Za-z0-9_-]{1,16})$/;
const EVENT =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/events\/([A-Za-z0-9_-]{1,48})$/;
const PERSON = /^orgs\/([A-Za-z0-9_-]{1,64})\/people\/([A-Za-z0-9_-]{1,64})$/;
const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;

export interface SlotRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly eventId: string;
  readonly slotId: string;
}

function match(re: RegExp, path: unknown, what: string): string[] {
  const m = typeof path === 'string' ? re.exec(path) : null;
  if (!m || m.slice(1).some((p) => p === '__proto__'))
    throw invalidInput(`The ${what} path is not valid.`);
  return m.slice(1);
}

export function parseSlotPath(path: unknown): SlotRef {
  const [orgId, unitId, eventId, slotId] = match(SLOT, path, 'slot') as [
    string,
    string,
    string,
    string,
  ];
  return { orgId, unitId, eventId, slotId };
}

export function parseEventPath(path: unknown): Omit<SlotRef, 'slotId'> {
  const [orgId, unitId, eventId] = match(EVENT, path, 'event') as [string, string, string];
  return { orgId, unitId, eventId };
}

export function parsePersonPath(path: unknown): { orgId: string; pid: string } {
  const [orgId, pid] = match(PERSON, path, 'person') as [string, string];
  return { orgId, pid };
}

export function parseUnitPath(path: unknown): { orgId: string; unitId: string } {
  const [orgId, unitId] = match(UNIT, path, 'unit') as [string, string];
  return { orgId, unitId };
}

export const unitPathOf = (orgId: string, unitId: string): string =>
  `orgs/${orgId}/units/${unitId}`;
export const eventPathOf = (r: Omit<SlotRef, 'slotId'>): string =>
  `orgs/${r.orgId}/units/${r.unitId}/events/${r.eventId}`;
export const slotsOf = (eventPath: string): string => `${eventPath}/slots`;
/** Server-only: this worker has made their one over-20 request for this event (R-HRS-063). */
export const requesterPathOf = (eventPath: string, pid: string): string =>
  `${eventPath}/requesters/${pid}`;
/** Server-only: which request holds a slot (never on the public slot, T-49 (4)). */
export const requestHoldPathOf = (slotPath: string): string => `${slotPath}/private/requestHold`;
export const assignmentPathOf = (slotPath: string): string => `${slotPath}/private/assignment`;
export const personPathOf = (orgId: string, pid: string): string => `orgs/${orgId}/people/${pid}`;
export const bookingPathOf = (orgId: string, pid: string, termId: string): string =>
  `orgs/${orgId}/people/${pid}/booking/${termId}`;
export const bookingCollectionOf = (orgId: string, pid: string): string =>
  `orgs/${orgId}/people/${pid}/booking`;
export const dropPathOf = (orgId: string, unitId: string, id: string): string =>
  `orgs/${orgId}/units/${unitId}/drops/${id}`;
export const membershipPathOf = (orgId: string, unitId: string, pid: string): string =>
  `orgs/${orgId}/units/${unitId}/memberships/${pid}`;

/** The slot IDs are `s1..sN`; anything else is not a slot this engine created. */
export const isSlotId = (id: unknown): id is string => isId(id) && /^s[1-9]\d{0,3}$/.test(id);
export const rateLimitPathOf = (orgId: string, pid: string): string =>
  `orgs/${orgId}/people/${pid}/claimRate/current`;

const REQUEST =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/overcapRequests\/([A-Za-z0-9_-]{1,64})$/;

export const requestsOf = (unitPath: string): string => `${unitPath}/overcapRequests`;
export const requestPathOf = (unitPath: string, id: string): string =>
  `${requestsOf(unitPath)}/${id}`;

/** `orgs/{o}/units/{u}/overcapRequests/{id}`, or INVALID_INPUT. */
export function parseRequestPath(path: unknown): { orgId: string; unitId: string; id: string } {
  const [orgId, unitId, id] = match(REQUEST, path, 'request') as [string, string, string];
  return { orgId, unitId, id };
}
