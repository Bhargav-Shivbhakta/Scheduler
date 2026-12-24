import { ApiError } from '../errors';
import type { ConfirmRow, Input, Output } from '../types';
import { CONFIRM_REASONS } from '../types';
import {
  assigneeView,
  audit,
  checkinPathOf,
  closesAt,
  nameOf,
  opensAt,
  ownEvent,
  requireOpen,
  settle,
  stateOf,
  UNDO_GRACE_MS,
  UNDO_MS,
  windowOf,
  EXTENSION_MIN,
} from './host-core';
import {
  HOST_ID,
  MIN,
  type AssigneeRec,
  type Disclosure,
  type HostRec,
  type HostState,
} from './host-state';
import { iso } from './state';

const COALESCE_MS = 15 * MIN;
export const CODE_CALLS_PER_MIN = 30;

/** The audited host view (T-22): one disclosure; the same subjects within 15 minutes add a view. */
function disclose(h: HostState, r: HostRec, now: number): void {
  const subjectIds = r.assignees.map((a) => a.personId);
  const same = (d: Disclosure) =>
    d.kind === 'host_view' &&
    d.eventPath === r.eventPath &&
    now - d.at < COALESCE_MS &&
    d.subjectIds.join() === subjectIds.join();
  const hit = h.disclosures.find(same);
  if (hit !== undefined) {
    hit.views += 1;
    return;
  }
  h.disclosures.push({
    kind: 'host_view',
    eventPath: r.eventPath,
    subjectIds,
    recipientKind: h.trial ? 'trial_participant' : 'school_official',
    basis: h.trial ? 'trial_consent' : 'legitimate_educational_interest',
    purpose: 'exam_supervision',
    at: now,
    views: 1,
  });
}

export function hostView(
  h: HostState,
  input: Input<'attendance.hostView'>,
  now: number,
): Output<'attendance.hostView'> {
  let r: HostRec;
  try {
    r = ownEvent(h, input.eventPath);
  } catch (e) {
    audit(h, 'attendance.hostViewRefused', now);
    throw e;
  }
  settle(r, now);
  disclose(h, r, now);
  return {
    assignees: r.assignees.map((a) => assigneeView(h, r, a, HOST_ID)),
    window: windowOf(r, now),
    cancelled: r.cancelled,
  };
}

export function windowRead(
  h: HostState,
  input: Input<'attendance.window'>,
  now: number,
): Output<'attendance.window'> {
  const r = ownEvent(h, input.eventPath);
  return { ...windowOf(r, now), serverNow: iso(now) };
}

/** The same code for every co-host: it depends only on the exam, the ISA and the minute (PC-13). */
export function codeFor(eventPath: string, personId: string, minute: number): string {
  let x = 7;
  for (const ch of `${eventPath}|${personId}|${minute}`) x = (x * 31 + ch.charCodeAt(0)) % 900_000;
  return String(100_000 + x);
}

export function code(
  h: HostState,
  input: Input<'attendance.code'>,
  now: number,
): Output<'attendance.code'> {
  const r = ownEvent(h, input.eventPath);
  // A host never sees their own code (R-CHK-010).
  if (input.personId === HOST_ID) throw new ApiError('NOT_AUTHORIZED');
  // Only a locked event has codes; the server answers CODE_INVALID for any other event.
  const state = stateOf(r, now);
  if (r.cancelled || state === 'posted') throw new ApiError('CODE_INVALID');
  requireOpen(r, now);
  const a = r.assignees.find((x) => x.personId === input.personId);
  if (a === undefined) throw new ApiError('NOT_ASSIGNED');
  if (a.status === 'checked_in')
    throw new ApiError('ALREADY_CHECKED_IN', a.at === undefined ? {} : { at: a.at });
  if (a.status !== 'assigned') throw new ApiError('NOT_ASSIGNED');
  const key = r.eventPath;
  const calls = (h.codeCalls[key] ?? []).filter((t) => now - t < MIN);
  if (calls.length >= CODE_CALLS_PER_MIN)
    throw new ApiError('RATE_LIMITED', { retryAfterMs: 5_000 });
  h.codeCalls[key] = [...calls, now];
  r.firstCodeShownAt ??= now;
  const minute = Math.floor(now / MIN);
  audit(h, 'attendance.codeViewed', now);
  const value = codeFor(r.eventPath, input.personId, minute);
  const eventId = r.eventPath.split('/').pop() ?? '';
  return { code: value, qr: `checkin:v1:${eventId}:${value}`, validUntil: iso((minute + 1) * MIN) };
}

/** The one extension: a second call is ALREADY_EXTENDED before the window is looked at. */
export function extend(
  h: HostState,
  input: Input<'attendance.extend'>,
  now: number,
): Output<'attendance.extend'> {
  const r = ownEvent(h, input.eventPath);
  if (r.extended) throw new ApiError('ALREADY_EXTENDED');
  requireOpen(r, now);
  if (closesAt(r) >= r.endsAt) throw new ApiError('EXTENSION_NOT_POSSIBLE');
  r.extended = true;
  audit(h, 'attendance.windowExtended', now, String(EXTENSION_MIN));
  return { ...windowOf(r, now), serverNow: iso(now) };
}

const checkinRow = (a: AssigneeRec, path: string, existing: boolean): ConfirmRow => ({
  checkinPath: path,
  status: 'present',
  method: a.method === 'none' ? null : a.method,
  at: a.at ?? null,
  existing,
});

function cleanPeople(ids: unknown): string[] {
  const list = Array.isArray(ids) ? (ids as unknown[]) : [];
  if (list.length < 1 || list.length > 40 || list.some((x) => typeof x !== 'string'))
    throw new ApiError('INVALID_INPUT');
  return [...new Set(list as string[])];
}

/**
 * Mark present: 1 to 40 distinct people, a fixed reason, from check-in open until the exam's end
 * plus 24 h (no "Mark all"). The server checks the input, then the host, then the window, then
 * each person; one answer row per person, in the order given.
 */
export function confirm(
  h: HostState,
  input: Input<'attendance.confirm'>,
  now: number,
): Output<'attendance.confirm'> {
  const ids = cleanPeople(input.personIds);
  if (!(CONFIRM_REASONS as readonly string[]).includes(input.reasonCode))
    throw new ApiError('INVALID_INPUT');
  const r = ownEvent(h, input.eventPath);
  if (ids.includes(HOST_ID)) throw new ApiError('NOT_AUTHORIZED');
  if (r.cancelled || now < opensAt(r) || now >= r.endsAt + 86_400_000)
    throw new ApiError('WINDOW_CLOSED');
  settle(r, now);
  return ids.map((id) => {
    const a = r.assignees.find((x) => x.personId === id);
    if (a === undefined) throw new ApiError('NOT_ASSIGNED');
    if (a.status === 'substitute_pending') throw new ApiError('SUBSTITUTION_EXISTS');
    const done = a.status === 'checked_in';
    if (!done) {
      a.before = a.status;
      a.status = 'checked_in';
      a.method = 'host';
      a.confirmedAt = now;
      a.confirmedBy = HOST_ID;
      a.undone = false;
      a.at = iso(now);
      if (now < closesAt(r)) r.firstHostConfirmAt ??= now;
      audit(h, 'attendance.markedPresent', now, input.reasonCode);
    }
    return checkinRow(a, checkinPathOf(r, id), done);
  });
}

/**
 * Undo: the host who marked, within 10 s of the server's time for it plus 2 s for the network.
 * A record with nothing to undo (never marked by a host, already undone, unknown) answers
 * `{undone: false}`; another host's mark is NOT_AUTHORIZED; a late undo is UNDO_EXPIRED.
 */
export function unconfirm(
  h: HostState,
  input: Input<'attendance.unconfirm'>,
  now: number,
): Output<'attendance.unconfirm'> {
  const checkinPath = String(input.checkinPath);
  const [path, personId] = checkinPath.split('/records/');
  const r = h.events.find((e) => e.eventPath === path);
  const a = r?.assignees.find((x) => x.personId === personId);
  if (r === undefined || a === undefined || a.confirmedAt === undefined || a.undone)
    return { checkinPath, undone: false };
  if (a.confirmedBy !== HOST_ID) throw new ApiError('NOT_AUTHORIZED');
  if (now >= a.confirmedAt + UNDO_MS + UNDO_GRACE_MS) throw new ApiError('UNDO_EXPIRED');
  a.status = a.before ?? 'assigned';
  a.method = 'none';
  a.undone = true;
  delete a.at;
  delete a.confirmedAt;
  audit(h, 'attendance.confirmUndone', now);
  return { checkinPath, undone: true };
}

export { nameOf };
