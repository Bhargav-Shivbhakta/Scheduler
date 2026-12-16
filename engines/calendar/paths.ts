import { invalidInput } from './errors';

const ID = '[A-Za-z0-9_-]{1,64}';
const EVENT = new RegExp(`^orgs/(${ID})/units/(${ID})/events/([A-Za-z0-9_-]{1,48})$`);
const OFFERING = new RegExp(`^orgs/(${ID})/units/(${ID})/offerings/(${ID})$`);

export interface EventRef {
  readonly orgId: string;
  readonly unitId: string;
  readonly eventId: string;
}

export function parseEventPath(path: unknown): EventRef {
  const m = typeof path === 'string' ? EVENT.exec(path) : null;
  if (!m) throw invalidInput('The event path is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string, eventId: m[3] as string };
}

export function parseOfferingPath(path: unknown): { orgId: string; unitId: string; id: string } {
  const m = typeof path === 'string' ? OFFERING.exec(path) : null;
  if (!m) throw invalidInput('The offering path is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string, id: m[3] as string };
}

export const unitPathOf = (orgId: string, unitId: string): string =>
  `orgs/${orgId}/units/${unitId}`;
export const eventPathOf = (orgId: string, unitId: string, id: string): string =>
  `orgs/${orgId}/units/${unitId}/events/${id}`;
export const policyPathOf = (orgId: string, unitId: string): string =>
  `orgs/${orgId}/units/${unitId}/policies/current`;
export const profilePathOf = (orgId: string): string => `orgs/${orgId}/public/profile`;
export const personPathOf = (orgId: string, pid: string): string => `orgs/${orgId}/people/${pid}`;
export const busyCollectionOf = (orgId: string, pid: string): string =>
  `orgs/${orgId}/people/${pid}/busyBlocks`;
