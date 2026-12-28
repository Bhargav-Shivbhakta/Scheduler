import {
  adminCancelEvent,
  adminUpdateEvent,
  addBusyBlock,
  cancelEvent,
  createEvent,
  isCalendarError,
  isLocked,
  parseEventPath,
  listDueForLock,
  lockDue,
  removeBusyBlock,
  updateEvent,
} from '@scheduler/engine-calendar';
import type {
  BookingPort,
  CalendarDeps,
  CalendarTx,
  EventDoc,
  EventQueryPort,
  SlotPort,
} from '@scheduler/engine-calendar';
import { resolveSessionChecked } from '@scheduler/engine-identity';
import type { Ctx, DocTx, IdentityDeps } from '@scheduler/engine-identity';
import type { AuditTx } from '@scheduler/engine-audit';
import { callableCode } from './identity-handlers';

/** Everything one calendar transaction needs: identity deps plus the calendar's ports. */
export interface CalendarHandlerDeps extends IdentityDeps, CalendarDeps {
  readonly tx: DocTx & CalendarTx;
  readonly auditTx: AuditTx;
  readonly slots: SlotPort;
  readonly bookings: BookingPort;
  readonly due: EventQueryPort;
}

export interface CalendarRuntime {
  transact<T>(fn: (deps: CalendarHandlerDeps) => Promise<T>): Promise<T>;
}

/** The lock-and-open job runs every 5 minutes (R-EXM-004). */
export const LOCK_JOB_SCHEDULE = 'every 5 minutes';

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  VERSION_CONFLICT: 'aborted',
  EVENT_LOCKED: 'failed-precondition',
  EVENT_CHANGING: 'failed-precondition',
  EVENT_NOT_LOCKED: 'failed-precondition',
  EVENT_STARTED: 'failed-precondition',
} as const;

/** Maps an engine error to a callable error; `appCode` lets the app show the right screen. */
export function calendarCallableCode(error: unknown) {
  if (isCalendarError(error)) {
    return { code: CODES[error.code], message: error.message, appCode: error.code };
  }
  return callableCode(error);
}

function asData(data: unknown, keys: readonly string[]): Record<string, unknown> {
  const ok = typeof data === 'object' && data !== null && !Array.isArray(data);
  const record = ok ? (data as Record<string, unknown>) : {};
  if (!ok || Object.keys(record).some((k) => !keys.includes(k))) {
    throw new Error('The request is not valid.');
  }
  return record;
}

const unitIdOf = (path: unknown): string => String(path).split('/')[3] ?? '';
const isAdminOf = (ctx: Ctx, path: unknown): boolean =>
  (ctx.units[unitIdOf(path)] ?? []).includes('unit_admin');

/**
 * The admin path serves locked events (to a unit admin); an unlocked event always takes the
 * host path, so an admin who is also its host can edit it (T-28). The lock state is read from
 * the event itself, not from the caller's roles alone.
 */
async function useAdminPath(ctx: Ctx, path: unknown, d: CalendarHandlerDeps): Promise<boolean> {
  parseEventPath(path); // validates before anything is read; throws INVALID_INPUT
  if (!isAdminOf(ctx, path)) return false;
  const event = await d.tx.get<EventDoc>(path as string);
  return event !== undefined && isLocked(event, d.now());
}

function call<T>(
  rt: CalendarRuntime,
  rawToken: unknown,
  run: (ctx: Ctx, d: CalendarHandlerDeps) => Promise<T>,
) {
  return rt.transact(async (deps) => run(await resolveSessionChecked(rawToken, deps), deps));
}

/** Callable `events.create`: a host of the offering. */
export function eventsCreate(rawToken: unknown, data: unknown, rt: CalendarRuntime) {
  return call(rt, rawToken, (ctx, d) => createEvent(ctx, data, d));
}

/** Callable `events.update`: the host before the lock; the unit admin after it. */
export function eventsUpdate(rawToken: unknown, data: unknown, rt: CalendarRuntime) {
  return call(rt, rawToken, async (ctx, d) => {
    const i = asData(data, ['eventPath', 'patch', 'version']);
    const change = (await useAdminPath(ctx, i['eventPath'], d)) ? adminUpdateEvent : updateEvent;
    return change(ctx, i['eventPath'] as string, i['patch'], i['version'], d);
  });
}

/** Callable `events.cancel`: the host before the lock; the unit admin after it. */
export function eventsCancel(rawToken: unknown, data: unknown, rt: CalendarRuntime) {
  return call(rt, rawToken, async (ctx, d) => {
    const i = asData(data, ['eventPath', 'reason', 'version']);
    const change = (await useAdminPath(ctx, i['eventPath'], d)) ? adminCancelEvent : cancelEvent;
    return change(ctx, i['eventPath'] as string, i['reason'], i['version'], d);
  });
}

/** Callable `busy.add`: a worker, on their own calendar only (the path is theirs, never sent). */
export function busyAdd(rawToken: unknown, data: unknown, rt: CalendarRuntime) {
  return call(rt, rawToken, (ctx, d) => {
    const i = asData(data, ['pattern']);
    return addBusyBlock(
      ctx,
      { personPath: `orgs/${ctx.orgId}/people/${ctx.pid}`, pattern: i['pattern'] },
      d,
    );
  });
}

/** Callable `busy.remove`: a worker removes one of their own blocks. */
export function busyRemove(rawToken: unknown, data: unknown, rt: CalendarRuntime) {
  return call(rt, rawToken, (ctx, d) => {
    const i = asData(data, ['id']);
    return removeBusyBlock(
      ctx,
      { personPath: `orgs/${ctx.orgId}/people/${ctx.pid}`, id: i['id'] },
      d,
    );
  });
}

export interface LockJobResult {
  readonly locked: number;
  readonly failed: number;
}

/**
 * The scheduled job body: list the events that are due, then lock each in its own transaction
 * (flow 3). One failing event never stops the rest, and a repeat run does nothing twice.
 */
export async function lockDueEvents(rt: CalendarRuntime): Promise<LockJobResult> {
  const paths = await rt.transact((d) => listDueForLock(d.due, d.now()));
  let locked = 0;
  let failed = 0;
  for (const path of paths) {
    try {
      const result = await rt.transact((d) => lockDue(path, d));
      if (result.locked) locked += 1;
    } catch (error) {
      failed += 1;
      const e = error as { code?: unknown; name?: unknown } | null;
      console.error('lock job: event failed', {
        path,
        error: String(e?.code ?? e?.name ?? 'Error'),
      });
    }
  }
  return { locked, failed };
}
