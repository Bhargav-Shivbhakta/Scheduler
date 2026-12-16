import {
  applyEventChange,
  isBookingError,
  claimSlot,
  holdSlot,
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
  NEEDS_OVER_CAP_REQUEST: 'failed-precondition',
  HOLD_NOT_ALLOWED: 'failed-precondition',
  SLOT_STATE: 'failed-precondition',
  BUSY_RETRY: 'aborted',
  RATE_LIMITED: 'resource-exhausted',
} as const;

/** Maps an engine error to a callable error; `appCode` and `reason` let the app show the screen. */
export function bookingCallableCode(error: unknown) {
  if (isBookingError(error)) {
    const message =
      error.code === 'RECORD_INVALID' ? 'Something went wrong. Try again.' : error.message;
    return { code: CODES[error.code], message, appCode: error.code, reason: error.reason };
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

function slotOf(data: unknown): string {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const keys = ok ? Object.keys(data) : [];
  const path = ok ? (data as Record<string, unknown>)['slotPath'] : undefined;
  if (keys.length !== 1 || typeof path !== 'string') throw new Error('The request is not valid.');
  return path;
}

/** Callable `slots.claim`. */
export async function slotsClaim(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return claimSlot(await session(rawToken, rt), slotOf(data), rt.booking);
}

/** Callable `slots.drop`. */
export async function slotsDrop(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return releaseSlot(await session(rawToken, rt), slotOf(data), rt.booking);
}

/** Callable `slots.hold`. */
export async function slotsHold(rawToken: unknown, data: unknown, rt: BookingRuntimes) {
  return holdSlot(await session(rawToken, rt), slotOf(data), rt.booking);
}

/** A person who left the unit, or whose roles no longer include `worker`, keeps no future slots. */
function losesWorkerRole(p: Record<string, unknown>): boolean {
  const roles = p['roles'];
  return p['active'] === false || (Array.isArray(roles) && !roles.includes('worker'));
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
    );
    return 'applied';
  }
  return 'ignored';
}
