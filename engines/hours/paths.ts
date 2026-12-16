import { invalidInput } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const PERSON = /^orgs\/([A-Za-z0-9_-]{1,64})\/people\/([A-Za-z0-9_-]{1,64})$/;
const UNIT = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/;
const SLOT =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})\/events\/[A-Za-z0-9_-]{1,48}\/slots\/[A-Za-z0-9_-]{1,16}$/;
const WEEK_KEY = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/;

/** An ID of 1 to 64 safe characters. `__proto__` is refused so IDs can be object keys. */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value) && value !== '__proto__';
}

export function requireId(value: unknown, what: string): string {
  if (!isId(value)) throw invalidInput(`The ${what} is not valid.`);
  return value;
}

/** ISO years with a week 53 start on a Thursday, or on a Wednesday when they are leap years. */
function hasWeek53(year: number): boolean {
  const first = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return first === 4 || (leap && first === 3);
}

/** A week key that exists: `2027-W53` is refused because 2027 has 52 weeks. */
export function requireWeekKey(value: unknown): string {
  if (typeof value !== 'string' || !WEEK_KEY.test(value))
    throw invalidInput('The week key must look like 2027-W05.');
  if (value.endsWith('W53') && !hasWeek53(Number(value.slice(0, 4))))
    throw invalidInput('That week does not exist in that year.');
  return value;
}

export function parsePersonPath(path: unknown): { orgId: string; pid: string } {
  const m = typeof path === 'string' ? PERSON.exec(path) : null;
  if (!m || !isId(m[1]) || !isId(m[2])) throw invalidInput('The person path is not valid.');
  return { orgId: m[1], pid: m[2] };
}

export function parseUnitPath(path: unknown): { orgId: string; unitId: string } {
  const m = typeof path === 'string' ? UNIT.exec(path) : null;
  if (!m || !isId(m[1]) || !isId(m[2])) throw invalidInput('The unit path is not valid.');
  return { orgId: m[1], unitId: m[2] };
}

export function parseSlotPath(path: unknown): { orgId: string; unitId: string } {
  const m = typeof path === 'string' ? SLOT.exec(path) : null;
  if (!m || !isId(m[1]) || !isId(m[2])) throw invalidInput('The slot path is not valid.');
  return { orgId: m[1], unitId: m[2] };
}

export const ledgerPathOf = (orgId: string, pid: string, weekKey: string): string =>
  `orgs/${orgId}/people/${pid}/ledgers/${weekKey}`;
export const membershipPathOf = (orgId: string, unitId: string, pid: string): string =>
  `orgs/${orgId}/units/${unitId}/memberships/${pid}`;
