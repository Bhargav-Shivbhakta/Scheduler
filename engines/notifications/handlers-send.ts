import { enqueue } from './enqueue';
import { recordInvalid } from './errors';
import type { Scope } from './handlers-types';
import { parseEventPath, requireId } from './paths';
import { TEMPLATES } from './templates';
import type { Template } from './templates';
import { MAX_RECIPIENTS } from './types';

const CODE = /^[A-Za-z0-9_.:/-]{1,200}$/;
export const text = (v: unknown): string => {
  if (typeof v !== 'string') throw recordInvalid('An event field is missing.');
  return v;
};
/** A fixed reason code from the event, or `other` when it is not a plain code. */
export const codeOf = (v: unknown): string => (typeof v === 'string' && CODE.test(v) ? v : 'other');

async function tell(
  s: Scope,
  kind: string,
  ids: readonly string[],
  rest: Record<string, unknown>,
  eventId = s.eventId,
) {
  if (ids.length > MAX_RECIPIENTS) throw recordInvalid('Too many recipients.');
  for (const recipientId of new Set(ids))
    await enqueue(s.tx, s.orgId, { eventId, kind, recipientId, ...rest } as never, s.d);
}

export const personOf = (s: Scope): string => requireId(s.p['personId'], 'person');

/** Who gets a personal notice, and when: the event's person by default, sent at once. */
export interface PersonOpts {
  readonly pid?: string;
  readonly sendAfter?: string;
  readonly eventId?: string;
}

export async function toPerson(
  s: Scope,
  kind: string,
  data: Record<string, string | number>,
  path?: string,
  o: PersonOpts = {},
) {
  const pid = o.pid ?? personOf(s);
  const startsAt =
    path === undefined ? null : await s.d.directory.startOf(s.orgId, parseEventPath(path).path);
  // A notice a former member may still get carries the address as it is now (Legal L10-2).
  const keeps = (TEMPLATES as Record<string, Template>)[kind]?.allowInactive === true;
  const emailSnapshot = keeps ? await s.d.directory.emailOf(s.orgId, pid) : null;
  const rest = { unitId: unitOf(s, path), data, startsAt, emailSnapshot };
  const when = o.sendAfter === undefined ? {} : { sendAfter: o.sendAfter };
  await tell(s, kind, [pid], { ...rest, ...when }, o.eventId);
}

export function unitOf(s: Scope, path?: string): string {
  return path === undefined ? requireId(s.p['unitId'], 'unit') : parseEventPath(path).unitId;
}

export const toAdmins = async (
  s: Scope,
  kind: string,
  unitId: string,
  data: Record<string, string>,
) => tell(s, kind, await s.d.directory.adminsOf(s.orgId, unitId), { unitId, data, startsAt: null });

export async function toHosts(s: Scope, kind: string, eventPath: string) {
  const ref = parseEventPath(eventPath);
  const hosts = await s.d.directory.hostsOf(s.orgId, ref.path);
  await tell(s, kind, hosts, { unitId: ref.unitId, data: { path: ref.path }, startsAt: null });
}
