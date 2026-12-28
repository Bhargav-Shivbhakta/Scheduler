import { invalidInput } from './errors';

const ID = '[A-Za-z0-9_-]{1,64}';
const ORG_PATH = new RegExp(`^orgs/(${ID})$`);
const UNIT_PATH = new RegExp(`^orgs/(${ID})/units/(${ID})(?:/.*)?$`);
const SAFE_SUFFIX = /^(?:\/[A-Za-z0-9_.-]+)*$/;

export interface UnitRef {
  readonly orgId: string;
  readonly unitId: string;
}

export function isId(value: unknown): value is string {
  return typeof value === 'string' && new RegExp(`^${ID}$`).test(value);
}

/** Parses `orgs/{o}`; anything else is INVALID_INPUT. */
export function parseOrgPath(path: unknown): string {
  const m = typeof path === 'string' ? ORG_PATH.exec(path) : null;
  if (!m) throw invalidInput('The organization path is not valid.');
  return m[1] as string;
}

/** Parses `orgs/{o}/units/{u}` (optionally followed by a deeper path without `..`). */
export function parseUnitPath(path: unknown): UnitRef {
  const text = typeof path === 'string' ? path : '';
  const m = UNIT_PATH.exec(text);
  const rest = m ? text.slice(`orgs/${m[1]}/units/${m[2]}`.length) : '';
  if (!m || !SAFE_SUFFIX.test(rest) || rest.includes('..'))
    throw invalidInput('The unit path is not valid.');
  return { orgId: m[1] as string, unitId: m[2] as string };
}

export const orgPath = (orgId: string): string => `orgs/${orgId}`;
export const unitPath = (orgId: string, unitId: string): string => `orgs/${orgId}/units/${unitId}`;
export const personPath = (orgId: string, pid: string): string => `orgs/${orgId}/people/${pid}`;
export const membershipPath = (orgId: string, unitId: string, pid: string): string =>
  `orgs/${orgId}/units/${unitId}/memberships/${pid}`;
export const emailIndexPath = (orgId: string, emailLower: string): string =>
  `orgs/${orgId}/emailIndex/${emailLower}`;
