import type { BookingError } from '../errors';
import { adminCancelEvent, adminUpdateEvent } from '../../calendar';
import { createBookingPort } from '../busy-port';
import { applyEventChange } from '../change';
import { claimAny } from '../claim-any';
import { claimSlot } from '../claim';
import { createSlotPort } from '../slot-port';
import { COORDINATOR_TEXT_VERSION } from './text';
import { requestOverCap } from './create';
import type { RequestResult } from './create';
import {
  bookingOf,
  ctxOf,
  errorOf,
  EVENT_PATH,
  iso,
  makeWorld,
  ORG,
  slotPath,
  START,
  UNIT_PATH,
} from '../testing.fakes';
import type { World } from '../testing.fakes';

export const ADMIN = ctxOf('a1', 'unit_admin');
export const APPROVE = {
  kind: 'approve',
  coordinatorConfirmed: true,
  textVersion: COORDINATOR_TEXT_VERSION,
} as const;
export const DECLINE = { kind: 'decline', reason: 'staffing' } as const;
export const REQUESTS = `${UNIT_PATH}/overcapRequests`;
export const reasonInput = { reasonCode: 'no_grading_assigned', otherCampusJob: 'no' } as const;

interface Options {
  readonly workers?: string[];
  readonly slots?: number;
  /** Each worker's default grading minutes in the unit; 1150 + a 90-minute slot is over 1200. */
  readonly grading?: number;
  readonly enabled?: boolean;
  /** Per-worker defaults that replace `grading` (a worker with room to spare, say). */
  readonly grades?: Readonly<Record<string, number>>;
}

/** A world where requests are switched on and every worker is near the soft limit. */
export function overWorld(o: Options = {}): World {
  const workers = o.workers ?? ['w1', 'w2'];
  const w = makeWorld(workers, o.slots ?? 2);
  w.store.seed(`orgs/${ORG}/flags/current`, { overCapRequestsEnabled: o.enabled ?? true });
  for (const pid of workers) {
    w.store.seedMember(`${UNIT_PATH}/memberships/${pid}`, {
      roles: ['worker'],
      workerAccess: {
        startsAt: '2020-01-01T00:00:00.000Z',
        endsAt: '2099-01-01T00:00:00.000Z',
        kind: 'term',
        termIds: [],
        setBy: 'import',
        noticeSentFor: null,
      },
      active: true,
      defaultGradingMinutesPerWeek: o.grades?.[pid] ?? o.grading ?? 1150,
    });
  }
  return w;
}

/** The numbers the worker is shown by the first call (nothing is held by it). */
export async function numbersOf(w: World, pid = 'w1', eventPath = EVENT_PATH) {
  const e = (await errorOf(claimAny(ctxOf(pid), eventPath, w.runtime))) as BookingError;
  return { code: e.code, details: e.details ?? {} };
}

/** Both steps: the first call's numbers, then the confirmation with exactly those. */
export async function ask(
  w: World,
  pid = 'w1',
  over: Record<string, unknown> = {},
  eventPath = EVENT_PATH,
) {
  const { details } = await numbersOf(w, pid, eventPath);
  const confirm = {
    textVersion: details['textVersion'],
    maxGradingMinutes: details['maxGradingMinutes'],
  };
  return requestOverCap(ctxOf(pid), eventPath, { ...reasonInput, ...confirm, ...over }, w.runtime);
}

export const doc = (w: World, path: string) => w.store.at<Record<string, unknown>>(path);
export const bookingDoc = (w: World, pid: string) =>
  w.store.at<Record<string, unknown>>(bookingOf(pid));
export type { RequestResult };

type Scope = Parameters<Parameters<World['runtime']['transact']>[0]>[0];
const calendarDeps = (s: Scope) => ({
  tx: s.tx,
  auditTx: s.auditTx,
  now: s.now,
  newId: s.newId,
  slots: createSlotPort(s.now),
  bookings: createBookingPort(s.now),
});

/** The ID of the last domain event of this type (a second change has its own). */
function lastEventId(w: World, type: string): string {
  const ids = w.store
    .paths('orgs/o1/domainEvents/')
    .filter((p) => w.store.at(p)?.['type'] === type);
  return ids[ids.length - 1]?.split('/').pop() as string;
}

/** An admin moves e1 to start `byMs` later and lasting `minutes`; Booking then applies the change. */
export async function moveEvent(w: World, byMs: number, minutes: number) {
  const version = (w.store.at(EVENT_PATH) as { version: number }).version;
  const patch = { startsAt: iso(START + byMs), endsAt: iso(START + byMs + minutes * 60_000) };
  const { event } = await w.runtime.transact((s) =>
    adminUpdateEvent(ADMIN, EVENT_PATH, patch, version, calendarDeps(s)),
  );
  const id = lastEventId(w, 'event.changed');
  return applyEventChange(EVENT_PATH, event.version, { ...w.runtime, domainEventId: id });
}

export async function cancelEventNow(w: World) {
  const version = (w.store.at(EVENT_PATH) as { version: number }).version;
  const { event } = await w.runtime.transact((s) =>
    adminCancelEvent(ADMIN, EVENT_PATH, 'schedule_change', version, calendarDeps(s)),
  );
  const id = lastEventId(w, 'event.cancelling');
  return applyEventChange(EVENT_PATH, event.version, { ...w.runtime, domainEventId: id });
}

/**
 * w1 holds slot 1 with a 90 minute credit and 1100 minutes of grading (1190 in all); an admin move
 * that lengthens the event to 90 minutes (credit 120) puts w1 over the soft limit by 20 minutes.
 */
export async function movedOver(o: Options = {}) {
  const w = overWorld({ grading: 1100, slots: 2, ...o });
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  const outcome = await moveEvent(w, 0, 90);
  return { w, outcome };
}

export const requestIn = (w: World): string =>
  w.store.paths(`${UNIT_PATH}/overcapRequests/`)[0] as string;
