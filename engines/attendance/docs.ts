import { recordInvalid } from './errors';
import type { EventRef } from './paths';
import type { CheckinDoc } from './types';
import { asRecord, instantOf, isId } from './validate';

const STATUSES = ['pending', 'present', 'no_check_in'];
const METHODS = ['code', 'host', 'correction'];
const orNull = (v: unknown, ok: (x: unknown) => boolean): boolean => v === null || ok(v);
const isInstant = (v: unknown): boolean => instantOf(v) !== undefined;
const isCode = (v: unknown): boolean => typeof v === 'string' && /^[a-z_]{1,32}$/.test(v);

function parseContest(v: unknown): boolean {
  const c = asRecord(v);
  return (
    c !== undefined && isInstant(c['at']) && isCode(c['reasonCode']) && isInstant(c['decideBy'])
  );
}

function parseCorrection(v: unknown): boolean {
  const c = asRecord(v);
  return (
    c !== undefined &&
    isInstant(c['at']) &&
    isCode(c['outcome']) &&
    isCode(c['reasonCode']) &&
    isId(c['decidedBy'])
  );
}

/** The stored check-in, validated field by field; a missing or odd field fails closed. */
export function parseCheckin(raw: unknown): CheckinDoc {
  const d = asRecord(raw);
  const ok =
    d !== undefined &&
    isId(d['eventId']) &&
    isId(d['personId']) &&
    isId(d['unitId']) &&
    Array.isArray(d['hostIds']) &&
    d['hostIds'].every(isId) &&
    STATUSES.includes(d['status'] as string) &&
    orNull(d['method'], (m) => METHODS.includes(m as string)) &&
    orNull(d['at'], isInstant) &&
    orNull(d['hostConfirmedAt'], isInstant) &&
    orNull(d['confirmedBy'], isId) &&
    orNull(d['reasonCode'], isCode) &&
    orNull(d['firstCodeShownAt'], isInstant) &&
    orNull(d['contest'], parseContest) &&
    orNull(d['correction'], parseCorrection) &&
    isInstant(d['updatedAt']);
  if (!ok) throw recordInvalid('check-in');
  return raw as CheckinDoc;
}

/**
 * A new check-in document: nothing recorded yet, with `over` applied. The first-view time and
 * any earlier request or decision carry over from `existing` so no later step loses them.
 */
// @rule R-CHK-022
export function buildCheckin(
  ref: EventRef,
  personId: string,
  hostIds: readonly string[],
  at: string,
  existing: CheckinDoc | undefined,
  over: Partial<CheckinDoc>,
): CheckinDoc {
  return {
    eventId: ref.eventId,
    personId,
    unitId: ref.unitId,
    hostIds,
    status: 'pending',
    method: null,
    at: null,
    hostConfirmedAt: null,
    confirmedBy: null,
    reasonCode: null,
    firstCodeShownAt: existing?.firstCodeShownAt ?? null,
    contest: existing?.contest ?? null,
    correction: existing?.correction ?? null,
    updatedAt: at,
    updatedBy: 'system',
    ...over,
  };
}
