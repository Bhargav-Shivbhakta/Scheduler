import { ApiError } from '../errors';
import type { Assignee, ExamState, HostEvent, HostWindow } from '../types';
import { DAY_MS, MIN, type AssigneeRec, type HostRec, type HostState } from './host-state';
import { iso, unitOf } from './state';

export const OPEN_BEFORE_MIN = 15;
export const CLOSE_AFTER_MIN = 10;
export const EXTENSION_MIN = 10;
export const LOCK_DAYS = 7;
export const UNDO_MS = 10_000;
export const UNDO_GRACE_MS = 2_000;

export const opensAt = (r: HostRec): number => r.startsAt - OPEN_BEFORE_MIN * MIN;
/** start + 10 min, or start + 20 min once extended, never after the exam's end (T2-016 section 1). */
export const closesAt = (r: HostRec): number =>
  Math.min(r.startsAt + (r.extended ? 20 : 10) * MIN, r.endsAt);
export const confirmBy = (r: HostRec): number => r.endsAt + DAY_MS;
export const ranCheckIn = (r: HostRec): boolean =>
  r.firstCodeShownAt !== undefined || r.firstHostConfirmAt !== undefined;

/** The close-out: at the close, unmarked ISAs get "No check-in recorded", or "not run" when nothing ran. */
export function settle(r: HostRec, now: number): void {
  if (now < closesAt(r)) return;
  for (const a of r.assignees) {
    if (a.status === 'assigned') a.status = ranCheckIn(r) ? 'no_check_in' : 'not_run';
  }
}

export function windowState(r: HostRec, now: number): HostWindow['state'] {
  if (now < opensAt(r)) return 'scheduled';
  if (now < closesAt(r)) return 'open';
  return ranCheckIn(r) ? 'closed' : 'not_run';
}

export function windowOf(r: HostRec, now: number): HostWindow {
  return {
    opensAt: iso(opensAt(r)),
    closesAt: iso(closesAt(r)),
    extended: r.extended,
    ...(r.firstCodeShownAt === undefined ? {} : { firstCodeShownAt: iso(r.firstCodeShownAt) }),
    state: windowState(r, now),
    confirmBy: iso(confirmBy(r)),
  };
}

export function stateOf(r: HostRec, now: number): ExamState {
  if (r.cancelled) return 'cancelled';
  if (now >= r.endsAt) return 'done';
  if (now >= opensAt(r)) return 'checkin_open';
  return now >= r.startsAt - LOCK_DAYS * DAY_MS ? 'locked' : 'posted';
}

export function eventView(h: HostState, r: HostRec, now: number): HostEvent {
  settle(r, now);
  const state = stateOf(r, now);
  const loc = h.locations.filter((l) => r.locationIds.includes(l.id));
  return {
    eventPath: r.eventPath,
    offeringPath: r.offeringPath,
    title: r.title,
    courseCode: r.courseCode,
    kind: r.kind,
    startsAt: iso(r.startsAt),
    endsAt: iso(r.endsAt),
    unit: unitOf(r.unitId),
    locations: loc,
    inPerson: r.inPerson,
    extraIsas: r.extraIsas,
    state,
    canEdit: state === 'posted',
    version: r.version,
    checkin: windowOf(r, now),
    filled: r.assignees.length,
    needed: r.needed + r.extraIsas,
  };
}

/** The signed-in person must hold the host role; every host callable begins here. */
export function requireHost(h: HostState): void {
  if (!h.roles.includes('host')) throw new ApiError('NOT_AUTHORIZED');
}

/** Only the host's own exams: another exam answers the same refusal as a missing one. */
export function ownEvent(h: HostState, eventPath: unknown): HostRec {
  requireHost(h);
  const found = h.events.find((e) => e.eventPath === eventPath);
  if (found === undefined) throw new ApiError('NOT_AUTHORIZED');
  return found;
}

export function nameOf(h: HostState, personId: string): string {
  return h.people.find((p) => p.personId === personId)?.displayName ?? '';
}

export function assigneeView(h: HostState, r: HostRec, a: AssigneeRec, mine: string): Assignee {
  const own = a.confirmedBy === mine && !a.undone && a.status === 'checked_in';
  return {
    personId: a.personId,
    displayName: nameOf(h, a.personId),
    status: a.status,
    ...(a.at === undefined ? {} : { at: a.at }),
    ...(a.afterStart ? { afterStart: true as const } : {}),
    ...(own
      ? { checkinPath: checkinPathOf(r, a.personId), confirmedAt: iso(a.confirmedAt ?? 0) }
      : {}),
  };
}

export const checkinPathOf = (r: HostRec, personId: string): string =>
  `${r.eventPath}/records/${personId}`;

/** Checks the exam is open for check-in actions at `now`; the closing instant is exclusive. */
export function requireOpen(r: HostRec, now: number): void {
  if (now < opensAt(r)) throw new ApiError('CHECKIN_NOT_OPEN', { at: iso(opensAt(r)) });
  if (now >= closesAt(r)) throw new ApiError('CHECKIN_CLOSED', { at: iso(confirmBy(r)) });
}

export function audit(h: HostState, action: string, at: number, detail?: string): void {
  h.audit.push(detail === undefined ? { action, at } : { action, at, detail });
}
