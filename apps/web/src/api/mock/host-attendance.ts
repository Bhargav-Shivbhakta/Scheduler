import { ApiError } from '../errors';
import type { Input, Output } from '../types';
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
  UNDO_GRACE_MS,
  UNDO_MS,
  windowOf,
  EXTENSION_MIN,
} from './host-core';
import { HOST_ID, MIN, type Disclosure, type HostRec, type HostState } from './host-state';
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
  const a = r.assignees.find((x) => x.personId === input.personId);
  // A host never sees their own code (R-CHK-010), and only their own exam's ISAs have one.
  if (a === undefined || input.personId === HOST_ID) throw new ApiError('NOT_AUTHORIZED');
  if (r.cancelled) throw new ApiError('SLOT_STATE');
  requireOpen(r, now);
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

export function extend(
  h: HostState,
  input: Input<'attendance.extend'>,
  now: number,
): Output<'attendance.extend'> {
  const r = ownEvent(h, input.eventPath);
  requireOpen(r, now);
  if (r.extended) throw new ApiError('ALREADY_EXTENDED');
  if (closesAt(r) >= r.endsAt) throw new ApiError('EXTENSION_NOT_POSSIBLE');
  r.extended = true;
  audit(h, 'attendance.windowExtended', now, String(EXTENSION_MIN));
  return { closesAt: iso(closesAt(r)), extended: true };
}

/** Mark present: 1 to 40 people, a fixed reason, until the exam's end plus 24 h (no "Mark all"). */
export function confirm(
  h: HostState,
  input: Input<'attendance.confirm'>,
  now: number,
): Output<'attendance.confirm'> {
  const r = ownEvent(h, input.eventPath);
  const ids = input.personIds;
  const bad = !Array.isArray(ids) || ids.length < 1 || ids.length > 40;
  if (bad || !(CONFIRM_REASONS as readonly string[]).includes(input.reasonCode))
    throw new ApiError('INVALID_INPUT');
  if (now < opensAt(r)) throw new ApiError('CHECKIN_NOT_OPEN', { at: iso(opensAt(r)) });
  if (now >= r.endsAt + 86_400_000) throw new ApiError('WINDOW_CLOSED');
  settle(r, now);
  const records = ids.map((id) => {
    const a = r.assignees.find((x) => x.personId === id);
    if (a === undefined) throw new ApiError('NOT_AUTHORIZED');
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
    return {
      personId: id,
      checkinPath: checkinPathOf(r, id),
      confirmedAt: iso(a.confirmedAt ?? now),
      existing: done,
      byCode: done && a.method === 'code',
    };
  });
  return { records };
}

/** Undo: the host who marked, within 10 s of the server's `confirmedAt` plus 2 s for the network. */
export function unconfirm(
  h: HostState,
  input: Input<'attendance.unconfirm'>,
  now: number,
): Output<'attendance.unconfirm'> {
  const [path, personId] = String(input.checkinPath).split('/records/');
  const r = h.events.find((e) => e.eventPath === path);
  const a = r?.assignees.find((x) => x.personId === personId);
  if (r === undefined || a === undefined) throw new ApiError('NOT_AUTHORIZED');
  ownEvent(h, r.eventPath);
  if (a.undone) return { undone: true };
  const fresh = a.status === 'checked_in' && a.method === 'host' && a.confirmedAt !== undefined;
  if (!fresh) throw new ApiError('UNDO_EXPIRED');
  if (a.confirmedBy !== HOST_ID) throw new ApiError('NOT_AUTHORIZED');
  if (now >= (a.confirmedAt ?? 0) + UNDO_MS + UNDO_GRACE_MS) throw new ApiError('UNDO_EXPIRED');
  a.status = a.before ?? 'assigned';
  a.method = 'none';
  a.undone = true;
  delete a.at;
  delete a.confirmedAt;
  audit(h, 'attendance.confirmUndone', now);
  return { undone: true };
}

export { nameOf };
