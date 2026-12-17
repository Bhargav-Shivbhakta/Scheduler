import { recordInvalid } from '../errors';
import { asRecord, isId } from '../validate';
import { DECLINE_REASONS, REQUEST_REASONS, REQUEST_STATES, VOID_REASONS } from './types';
import type { RequestDoc } from './types';

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isIso = (v: unknown): v is string =>
  typeof v === 'string' && new Date(Date.parse(v)).toISOString() === v;
const nullOr = <T>(v: unknown, ok: (x: unknown) => x is T): boolean => v === null || ok(v);
const oneOf =
  (list: readonly unknown[]) =>
  (v: unknown): v is string =>
    list.includes(v);
const END_REASONS = [...DECLINE_REASONS, ...VOID_REASONS];

/** The stored request, or RECORD_INVALID: every field is checked and nothing is defaulted. */
export function parseRequest(raw: unknown): RequestDoc {
  const r = asRecord(raw);
  const ok =
    r !== undefined &&
    [r['personId'], r['unitId'], r['eventId']].every(isId) &&
    typeof r['slotPath'] === 'string' &&
    typeof r['weekKey'] === 'string' &&
    isCount(r['requestedMinutes']) &&
    ['claim', 'event_moved'].includes(r['origin'] as string) &&
    oneOf(REQUEST_REASONS)(r['reasonCode']) &&
    oneOf(REQUEST_STATES)(r['state']) &&
    typeof r['workerConfirmed'] === 'boolean' &&
    nullOr(r['confirmedMaxGradingMinutes'], isCount) &&
    nullOr(r['confirmationTextVersion'], (v): v is string => typeof v === 'string') &&
    ['yes', 'no', null].includes(r['otherCampusJob'] as string | null) &&
    typeof r['coordinatorConfirmed'] === 'boolean' &&
    nullOr(r['coordinatorTextVersion'], (v): v is string => typeof v === 'string') &&
    [r['createdAt'], r['expiresAt'], r['reminderAt']].every(isIso) &&
    typeof r['reminderSent'] === 'boolean' &&
    nullOr(r['decidedBy'], isId) &&
    nullOr(r['decidedAt'], isIso) &&
    nullOr(r['endReason'], oneOf(END_REASONS)) &&
    nullOr(r['approvedAt'], isIso) &&
    isCount(r['version']);
  if (!ok) throw recordInvalid('request');
  return raw as RequestDoc;
}
