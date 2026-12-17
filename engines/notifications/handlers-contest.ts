import { cancelQueued, enqueue } from './enqueue';
import { invalidInput } from './errors';
import { personOf, text, toPerson, unitOf } from './handlers';
import type { Handler, Scope } from './handlers';
import { sha256Hex } from './hash';
import { parseEventPath } from './paths';
import { TEMPLATES } from './templates';
import type { Template } from './templates';
import { MAX_RECIPIENTS } from './types';

const HOUR = 3_600_000;
/** Reminders to the unit's admins this long before the decide-by time (Legal A-4). */
const REMINDERS: readonly (readonly [string, number])[] = [
  ['d3', 72 * HOUR],
  ['d1', 24 * HOUR],
];

const pathOf = (s: Scope): string => text(s.p['path']);
const eventOf = (s: Scope): string => text(s.p['eventPath']);

/** One contest has one family of queued messages, keyed by its record and person. */
const contestKey = (s: Scope): string =>
  `c_${sha256Hex(`${pathOf(s)}:${personOf(s)}`).slice(0, 24)}`;

// @rule R-NOT-046
async function toMany(
  s: Scope,
  ids: readonly string[],
  m: { eventId: string; kind: string; unitId: string; data: Record<string, string>; at?: Date },
) {
  if (ids.length > MAX_RECIPIENTS) throw invalidInput('Too many recipients.');
  const sendAfter = m.at === undefined ? {} : { sendAfter: m.at.toISOString() };
  // A notice a former member may still get carries the address as it is now (Legal L10-17).
  const keeps = (TEMPLATES as Record<string, Template>)[m.kind]?.allowInactive === true;
  for (const recipientId of new Set(ids)) {
    const { eventId, kind, unitId, data } = m;
    const emailSnapshot = keeps ? await s.d.directory.emailOf(s.orgId, recipientId) : null;
    const rest = { recipientId, unitId, data, startsAt: null, emailSnapshot, ...sendAfter };
    await enqueue(s.tx, s.orgId, { eventId, kind, ...rest } as never, s.d);
  }
}

/**
 * A contest was opened (Legal A-1, A-4, L10-13): the unit's admins hear of it at once (no name),
 * get a reminder 3 days and 1 day before the decide-by time, and at that time the organization's
 * admins are told and the person hears it is not decided yet. Nothing is ever decided here.
 */
// @rule R-NOT-023
export const contested: Handler = async (s) => {
  const decideBy = Date.parse(text(s.p['decideBy']));
  if (Number.isNaN(decideBy)) throw invalidInput('The decide-by time is not valid.');
  const ref = parseEventPath(eventOf(s));
  const key = contestKey(s);
  const data = { unitId: ref.unitId, path: ref.path };
  const admins = await s.d.directory.adminsOf(s.orgId, ref.unitId);
  const base = { unitId: ref.unitId, data };
  await toMany(s, admins, { ...base, eventId: s.eventId, kind: 'contest_opened' });
  for (const [tag, lead] of REMINDERS) {
    const at = new Date(decideBy - lead);
    if (at.getTime() > s.d.now().getTime())
      await toMany(s, admins, { ...base, eventId: `${key}_${tag}`, kind: 'contest_decide_by', at });
  }
  const due = new Date(decideBy);
  const org = await s.d.directory.orgAdminsOf(s.orgId);
  await toMany(s, org, { ...base, eventId: `${key}_x`, kind: 'contest_escalated', at: due });
  await toMany(s, [personOf(s)], {
    ...base,
    eventId: `${key}_o`,
    kind: 'contest_overdue',
    data: { path: ref.path },
    at: due,
  });
};

/** Takes back every queued reminder, escalation and overdue notice of one contest. */
export async function withdraw(s: Scope, unitId: string): Promise<void> {
  const key = contestKey(s);
  const admins = await s.d.directory.adminsOf(s.orgId, unitId);
  const org = await s.d.directory.orgAdminsOf(s.orgId);
  const plan: [string, string, readonly string[]][] = [
    ...REMINDERS.map(
      ([tag]) =>
        [`${key}_${tag}`, 'contest_decide_by', admins] as [string, string, readonly string[]],
    ),
    [`${key}_x`, 'contest_escalated', org],
    [`${key}_o`, 'contest_overdue', [personOf(s)]],
  ];
  for (const [eventId, kind, recipientIds] of plan)
    if (recipientIds.length > 0)
      await cancelQueued(s.tx, s.orgId, { eventId, kinds: [kind], recipientIds }, s.d);
}

/** A correction decides the contest: the person hears the outcome and the open items are withdrawn. */
// @rule R-NOT-023
export const corrected: Handler = async (s) => {
  const event = eventOf(s);
  await toPerson(s, 'contest_decided', { path: event, outcome: text(s.p['outcome']) }, event);
  await withdraw(s, unitOf(s, event));
};
