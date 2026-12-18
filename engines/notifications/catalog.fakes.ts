import { EVENT_PAYLOAD_FIELDS, type CatalogEventType } from '../audit';
import { EVENT_PATH, ORG, SLOT_PATH } from './testing.ports.fakes';

export const CHECKIN_PATH = `orgs/${ORG}/units/u1/checkins/e1_pw1`;

const SAMPLE: Readonly<Record<string, unknown>> = {
  path: CHECKIN_PATH,
  eventPath: EVENT_PATH,
  offeringPath: 'orgs/o1/units/u1/offerings/off1',
  personId: 'pw1',
  method: 'host',
  confirmUntil: '2027-03-11T19:00:00.000Z',
  contestUntil: '2027-03-31T18:15:00.000Z',
  decideBy: '2027-03-20T20:00:00.000Z',
  unitId: 'u1',
  version: 3,
  minutes: 60,
  termId: 't1',
  orgPath: `orgs/${ORG}`,
  startsAt: ['2027-03-12T18:00:00.000Z'],
  active: true,
  roles: ['worker'],
  previousRoles: [],
  orgId: ORG,
  reason: 'roster_removal',
  state: 'open',
  noticeMinutes: 5000,
  slotPath: SLOT_PATH,
  weekKey: '2027-W10',
  confirmationId: 'c1',
  expiresAt: '2027-03-11T18:00:00.000Z',
  originalAbsent: false,
  outcome: 'present',
  walkInId: 'pw2',
};

/**
 * A payload with exactly the fields the Audit event catalog lists for `type`. The emitting
 * engines' tests prove their real events carry those fields, so this is the real shape.
 */
export function payloadOf(
  type: CatalogEventType,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  const base = type.startsWith('slot.') ? { path: SLOT_PATH } : {};
  const decided = type === 'attendance.walkInDecided' ? { outcome: 'approved' } : {};
  const out: Record<string, unknown> = {};
  for (const field of EVENT_PAYLOAD_FIELDS[type]) out[field] = SAMPLE[field];
  return { ...out, ...base, ...decided, ...over };
}
