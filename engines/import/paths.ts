import { createHash } from 'node:crypto';
import { invalid } from './errors';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const FILE_REF =
  /^orgs\/([A-Za-z0-9_-]{1,64})\/imports\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})$/;

export const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

export function requireId(v: unknown, what: string): string {
  if (!isId(v)) throw invalid(`The ${what} is not valid.`);
  return v;
}

/** Short deterministic ID from text (idempotent re-imports land on the same document). */
export const hashId = (prefix: string, text: string): string =>
  `${prefix}${createHash('sha256').update(text).digest('hex').slice(0, 28)}`;

/** The upload must sit under this organization's own private prefix (and name this unit). */
export function requireFileRef(ref: unknown, orgId: string, unitId: string): string {
  const m = typeof ref === 'string' ? FILE_REF.exec(ref) : null;
  if (m === null || m[1] !== orgId || m[2] !== unitId) throw invalid('The file is not valid.');
  return ref as string;
}

export const unitOf = (o: string, u: string): string => `orgs/${o}/units/${u}`;
export const jobPath = (o: string, u: string, id: string): string =>
  `${unitOf(o, u)}/imports/${id}`;
export const jobsOf = (o: string, u: string): string => `${unitOf(o, u)}/imports`;
export const rowsPath = (o: string, u: string, id: string, i: number): string =>
  `${jobPath(o, u, id)}/rows/${i}`;
export const rowsOf = (o: string, u: string, id: string): string => `${jobPath(o, u, id)}/rows`;
export const termPath = (o: string, t: string): string => `orgs/${o}/terms/${t}`;
export const termsOf = (o: string): string => `orgs/${o}/terms`;
export const locationPath = (o: string, id: string): string => `orgs/${o}/locations/${id}`;
export const offeringPath = (o: string, u: string, id: string): string =>
  `${unitOf(o, u)}/offerings/${id}`;
export const personPath = (o: string, p: string): string => `orgs/${o}/people/${p}`;
export const emailIndexPath = (o: string, email: string): string => `orgs/${o}/emailIndex/${email}`;
export const enrollmentsOf = (o: string, p: string): string => `${personPath(o, p)}/enrollments`;
export const enrollmentPath = (o: string, p: string, off: string): string =>
  `${personPath(o, p)}/enrollments/${off}`;
export const busyOf = (o: string, p: string): string => `${personPath(o, p)}/busyBlocks`;
export const busyPath = (o: string, p: string, id: string): string => `${busyOf(o, p)}/${id}`;
export const bookingPath = (o: string, p: string, term: string): string =>
  `${personPath(o, p)}/booking/${term}`;
export const sourcesOf = (o: string, u: string, term: string): string =>
  `${unitOf(o, u)}/rosterSources/${term}/members`;
export const sourcePath = (o: string, u: string, term: string, key: string): string =>
  `${sourcesOf(o, u, term)}/${key}`;
export const removalPath = (o: string, u: string, term: string, pid: string): string =>
  `${unitOf(o, u)}/removals/${term}_${pid}`;
export const dueOf = (o: string, u: string): string => `${unitOf(o, u)}/removalsDue`;
export const removalStatePath = (o: string, u: string, term: string): string =>
  `${unitOf(o, u)}/removalState/${term}`;
export const duePath = (o: string, u: string, term: string, key: string): string =>
  `${dueOf(o, u)}/${term}_${key}`;
export const destructionPath = (o: string, id: string): string =>
  `orgs/${o}/destructionRecords/${id}`;
export const orgPath = (o: string): string => `orgs/${o}`;
export const policyPath = (o: string): string => `orgs/${o}/policy/current`;

/** Key of a person inside Import's own records: a hash of the email, never the email itself. */
export const emailKey = (emailLower: string): string => hashId('e', emailLower);
