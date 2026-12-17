import {
  applyEventChange,
  isBookingError,
  claimAny,
  claimSlot,
  holdSlot,
  readEventAssignments,
  readHostSlots,
  readUnitDrops,
  unwrapRead,
  releaseAllForPerson,
  releaseSlot,
} from '@scheduler/engine-booking';
import type { BookingRuntime } from '@scheduler/engine-booking';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { callableCode } from './identity-handlers';
import type { Runtime } from './identity-handlers';

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  RECORD_INVALID: 'internal',
  BOOKING_RECORD_MISSING: 'failed-precondition',
  SLOT_TAKEN: 'already-exists',
  NOT_ELIGIBLE: 'failed-precondition',
  EVENT_NOT_LOCKED: 'failed-precondition',
  EVENT_STARTED: 'failed-precondition',
  EVENT_CHANGING: 'failed-precondition',
  HOUR_CAP_HARD: 'failed-precondition',
  HOUR_CAP_SOFT: 'failed-precondition',
  NEEDS_HOUR_REASON: 'failed-precondition',
  NEEDS_WORKER_RECONFIRM: 'failed-precondition',
  OVER_CAP_TOO_LATE: 'failed-precondition',
  OVER_CAP_NOT_APPROVABLE: 'failed-precondition',
  ALLOCATION_TOO_LOW: 'failed-precondition',
  REQUEST_ALREADY_PENDING: 'already-exists',
  REQUEST_ALREADY_MADE: 'already-exists',
  REQUEST_EXPIRED: 'failed-precondition',
  REQUEST_NOT_PENDING: 'failed-precondition',
  REQUEST_NOT_FOUND: 'not-found',
  STALE_VERSION: 'aborted',
  SELF_DECISION: 'permission-denied',
  HOLD_NOT_ALLOWED: 'failed-precondition',
  SLOT_STATE: 'failed-precondition',
  BUSY_RETRY: 'aborted',
  RATE_LIMITED: 'resource-exhausted',
  ENROLLMENT_UNANSWERED: 'failed-precondition',
} as const;

/** Maps an engine error to a callable error; `appCode` and `reason` let the app show the screen. */
export function bookingCallableCode(error: unknown) {
  if (isBookingError(error)) {
    const message =
      error.code === 'RECORD_INVALID' ? 'Something went wrong. Try again.' : error.message;
    return {
      code: CODES[error.code],
      message,
      appCode: error.code,
      reason: error.reason,
      details: error.details,
    };
  }
  return callableCode(error);
}

export interface BookingRuntimes {
  readonly identity: Runtime;
  readonly booking: BookingRuntime;
}

/** Who is calling, resolved in its own transaction; the claim itself retries on its own. */
function session(rawToken: unknown, rt: BookingRuntimes): Promise<Ctx> {
  return rt.identity.transact((deps) => resolveSessionChecked(rawToken, deps));
}

/** The one string field a request must carry, and nothing else. */
function onlyField(data: unknown, key: string): string {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const keys = ok ? Object.keys(data) : [];
  const value = ok ? (data as Record<string, unknown>)[key] : undefined;
  if (keys.length !== 1 || typeof value !== 'string') throw new Error('The request is not valid.');
  return value;
}
const slotOf = (data: unknown): string => onlyField(data, 'slotPath');

/** Callable `slots.claim`: one slot, only for the caller's own live hold (R-CLM-037). */
export async function slotsClaim(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return claimSlot(await session(rawToken, rt), slotOf(data), rt.booking, { ownHoldOnly: true });
}

/** Callable `slots.claimAny`: the server picks a free slot of the event (R-CLM-036). */
export async function slotsClaimAny(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return claimAny(await session(rawToken, rt), onlyField(data, 'eventPath'), rt.booking);
}

/** Callable `events.assignments`: a unit admin's audited read (R-SEC-053). */
export async function eventAssignments(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const ctx = await session(rawToken, rt);
  const path = onlyField(data, 'eventPath');
  return unwrapRead(await rt.booking.transact((deps) => readEventAssignments(ctx, path, deps)));
}

/** Callable `events.hostSlots`: a host's view of an event's slots, held shown as open (T-56). */
export async function eventHostSlots(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const ctx = await session(rawToken, rt);
  const path = onlyField(data, 'eventPath');
  return rt.booking.snapshot((reader) => readHostSlots(ctx, path, reader));
}

/** `{unitPath, termId, afterId?, limit?}` and nothing else. */
function dropQueryOf(data: unknown) {
  const r = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  const allowed = ['unitPath', 'termId', 'afterId', 'limit'];
  if (Object.keys(r).some((k) => !allowed.includes(k)) || typeof r['unitPath'] !== 'string')
    throw new Error('The request is not valid.');
  const { unitPath, ...drops } = r;
  return { unitPath, drops: drops as never };
}

/** Callable `units.drops`: a unit admin's audited read (R-SEC-053). */
export async function unitDrops(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  const ctx = await session(rawToken, rt);
  const query = dropQueryOf(data);
  return unwrapRead(
    await rt.booking.transact((deps) => readUnitDrops(ctx, query.unitPath, query.drops, deps)),
  );
}

/** Callable `slots.drop`. */
export async function slotsDrop(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return releaseSlot(await session(rawToken, rt), slotOf(data), rt.booking);
}

/** Callable `slots.hold`. */
export async function slotsHold(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return holdSlot(await session(rawToken, rt), slotOf(data), rt.booking);
}

/**
 * A person who HELD the worker role and left the unit, or whose roles no longer include it, keeps
 * no future slots. A grant to someone who never held it (a professor imported, an admin appointed)
 * is not a loss (Legal L10-10); an event without `previousRoles` is not treated as one.
 */
function losesWorkerRole(p: Record<string, unknown>): boolean {
  const roles = p['roles'];
  const before = p['previousRoles'];
  const held = Array.isArray(before) && before.includes('worker');
  return held && (p['active'] === false || (Array.isArray(roles) && !roles.includes('worker')));
}

interface DomainEventDoc {
  readonly type?: unknown;
  readonly payload?: unknown;
}

/**
 * The consumer for one new domain event (the Firestore trigger passes the document). Only
 * `event.changed`, `event.cancelling` and `membership.changed` with `active: false` matter to
 * Booking; every other event is ignored.
 */
export async function consumeDomainEvent(
  orgId: string,
  id: string,
  doc: DomainEventDoc,
  runtime: BookingRuntime,
): Promise<'ignored' | 'applied'> {
  const p = (typeof doc.payload === 'object' && doc.payload !== null ? doc.payload : {}) as Record<
    string,
    unknown
  >;
  if (doc.type === 'event.changed' || doc.type === 'event.cancelling') {
    await applyEventChange(p['path'] as string, p['version'] as number, {
      ...runtime,
      domainEventId: id,
    });
    return 'applied';
  }
  if (doc.type === 'membership.changed' && losesWorkerRole(p)) {
    await releaseAllForPerson(
      `orgs/${orgId}/people/${String(p['personId'])}`,
      `orgs/${orgId}/units/${String(p['unitId'])}`,
      runtime,
      {
        eventKey: id,
        closedTermId: typeof p['termId'] === 'string' ? p['termId'] : 'current',
        // The access window ran out: the notice says so rather than "removed" (R-NOT-051).
        ...(p['reason'] === 'access_ended' ? { reason: 'access_ended' as const } : {}),
      },
    );
    return 'applied';
  }
  return 'ignored';
}
