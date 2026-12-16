import { emit, record } from '../audit';
import type { EventDoc } from './types';
import type { TrailDeps } from './ports';

/** Retention categories this engine declares on its entries (R-PRV-028). */
export const EVENT_CATEGORY = 'events';
export const BUSY_CATEGORY = 'busyBlocks';

const FIELDS: ReadonlySet<string> = new Set([
  'offeringId',
  'hostIds',
  'kind',
  'startsAt',
  'endsAt',
  'locationIds',
  'inPerson',
  'requestedExtraSlots',
  'requiredSlots',
  'creditMinutes',
  'shortNotice',
  'status',
  'lockAt',
  'lockedAt',
  'cancelReason',
  'version',
  'path',
  'unitId',
  'blockId',
  'source',
  'pattern',
  'pattern.kind',
  'pattern.startsAt',
  'pattern.endsAt',
  'pattern.isoWeekday',
  'pattern.startMinute',
  'pattern.endMinute',
  'pattern.firstDate',
  'pattern.lastDate',
]);
export const allowCalendarField = (path: string): boolean => FIELDS.has(path);

/** The audit-visible fields of an event (no head counts of people, only the plan). */
export function snapshotOf(e: EventDoc): Record<string, unknown> {
  return {
    offeringId: e.offeringId,
    hostIds: [...e.hostIds],
    kind: e.kind,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    locationIds: [...e.locationIds],
    inPerson: e.inPerson,
    requestedExtraSlots: e.requestedExtraSlots,
    requiredSlots: e.requiredSlots,
    creditMinutes: e.creditMinutes,
    shortNotice: e.shortNotice,
    status: e.status,
    lockAt: e.lockAt,
    lockedAt: e.lockedAt,
    cancelReason: e.cancelReason,
    version: e.version,
  };
}

export interface TrailWrite {
  readonly actorId: string;
  readonly action: string;
  readonly target: string;
  readonly category: string;
  readonly before?: Record<string, unknown>;
  readonly after?: Record<string, unknown>;
  readonly reason?: string;
  readonly subjectIds?: readonly string[];
  readonly event: { readonly type: string; readonly payload: Record<string, unknown> };
  /** Deterministic ID of the domain event, so a repeat can never write it twice. */
  readonly eventId?: string;
}

/** One audit entry and one domain event, written in the caller's transaction (R-SEC-027). */
export async function writeTrail(deps: TrailDeps, orgId: string, w: TrailWrite): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowCalendarField };
  await record(
    deps.auditTx,
    orgId,
    {
      actorId: w.actorId,
      action: w.action,
      target: w.target,
      categories: [w.category],
      ...(w.before === undefined ? {} : { before: w.before }),
      ...(w.after === undefined ? {} : { after: w.after }),
      ...(w.reason === undefined ? {} : { reason: w.reason }),
      ...(w.subjectIds === undefined ? {} : { subjectIds: w.subjectIds }),
    },
    writeDeps,
  );
  await emit(deps.auditTx, orgId, w.event, writeDeps, w.eventId);
}
