import { ApiError } from '../errors';
import {
  CONTEST_REASONS,
  PREF_TYPES,
  type BusyBlock,
  type Input,
  type Output,
  type PrefType,
} from '../types';
import { MOCK_CODE, UNITS, type MockState } from './state';

const DAY = 86_400_000;
const FIELDS = ['kind', 'startsAt', 'endsAt', 'weekday', 'startMinute', 'endMinute'];

export function busyAdd(
  state: MockState,
  input: Input<'busy.add'>,
  now: number,
): Output<'busy.add'> {
  // Mirrors R-PRV-030: a busy block carries times only; any other field is refused.
  if (Object.keys(input).some((k) => !FIELDS.includes(k))) throw new ApiError('INVALID_INPUT');
  const id = `b${state.nextId++}`;
  let block: BusyBlock;
  let overlaps = false;
  if (input.kind === 'once') {
    const start = Date.parse(input.startsAt);
    const end = Date.parse(input.endsAt);
    const bad = !(start < end) || end <= now || end - start > 14 * DAY;
    if (Number.isNaN(start) || Number.isNaN(end) || bad) throw new ApiError('INVALID_INPUT');
    overlaps = state.mine.some((s) => Date.parse(s.startsAt) < end && Date.parse(s.endsAt) > start);
    block = { ...input, id };
  } else {
    const ok = input.weekday >= 1 && input.weekday <= 7 && input.startMinute < input.endMinute;
    if (!ok || input.endMinute > 1440) throw new ApiError('INVALID_INPUT');
    block = { ...input, id };
  }
  state.busy.push(block);
  return { block, overlapsHeldSlot: overlaps };
}

export function busyRemove(state: MockState, input: Input<'busy.remove'>): Output<'busy.remove'> {
  state.busy = state.busy.filter((b) => b.id !== input.id);
  return { id: input.id };
}

/** Mirrors the server: 6 digits, 5 attempts per minute, only the person's own current code. */
export function checkIn(
  state: MockState,
  input: Input<'attendance.checkIn'>,
  now: number,
): Output<'attendance.checkIn'> {
  state.checkInAttempts = state.checkInAttempts.filter((t) => now - t < 60_000);
  if (state.checkInAttempts.length >= 5)
    throw new ApiError('RATE_LIMITED', { retryAfterMs: 15_000 });
  state.checkInAttempts.push(now);
  const slot = state.mine.find((s) => s.eventPath === input.eventPath);
  if (slot === undefined) throw new ApiError('NOT_AUTHORIZED');
  if (!/^\d{6}$/.test(input.code) || input.code !== MOCK_CODE) throw new ApiError('CODE_INVALID');
  state.mine = state.mine.map((s) => (s === slot ? { ...s, state: 'checked_in' as const } : s));
  return { at: new Date(now).toISOString(), existing: false };
}

export function prefsOut(state: MockState): Output<'prefs.get'> {
  const phone = state.trial.phoneRequired
    ? { needsSecondFactor: true as const, unlocks: ['host'] }
    : {};
  return { muted: state.muted, calendarFeedActive: state.calendarActive, ...phone };
}

export function prefsUpdate(
  state: MockState,
  input: Input<'prefs.update'>,
): Output<'prefs.update'> {
  const optional: readonly string[] = PREF_TYPES.optional;
  // Required notices can never be muted: refuse any other type.
  if (!input.muted.every((t) => optional.includes(t))) throw new ApiError('INVALID_INPUT');
  state.muted = [...new Set<PrefType>(input.muted)];
  return prefsOut(state);
}

export function rotateToken(state: MockState): Output<'calendar.rotateToken'> {
  state.calendarActive = true;
  const token = `t${state.nextId++}x${Math.floor(Math.random() * 1e9).toString(36)}`;
  return { url: `https://scheduler.example.invalid/ics/${token}` };
}

/** Asks for a correction of a missing check-in; the slot stays as it is until the coordinator decides. */
export function contest(
  state: MockState,
  input: Input<'attendance.contest'>,
  now: number,
): Output<'attendance.contest'> {
  if (!(CONTEST_REASONS as readonly string[]).includes(input.reason)) {
    throw new ApiError('INVALID_INPUT');
  }
  const slot = state.mine.find(
    (s) => s.noCheckin?.checkinPath === input.checkinPath && s.state === 'no_checkin',
  );
  if (slot === undefined) throw new ApiError('NOT_CONTESTABLE');
  if (Date.parse(slot.noCheckin?.contestBy ?? '') <= now) throw new ApiError('WINDOW_CLOSED');
  return {
    checkinPath: input.checkinPath,
    decideBy: new Date(now + 14 * 86_400_000).toISOString(),
  };
}

export function registerDevice(
  state: MockState,
  input: Input<'devices.register'>,
): Output<'devices.register'> {
  if (typeof input.token !== 'string' || input.token === '') throw new ApiError('INVALID_INPUT');
  state.devices.add(input.token);
  state.deviceRegistrations += 1;
  return { registered: true };
}

export function unregisterDevice(
  state: MockState,
  input: Input<'devices.unregister'>,
): Output<'devices.unregister'> {
  if (typeof input.token !== 'string' || input.token === '') throw new ApiError('INVALID_INPUT');
  state.devices.delete(input.token);
  return { unregistered: true };
}

/** The mock holds no change notices: every exam gets the one refusal the server gives (C7). */
export function changeNotice(
  state: MockState,
  input: Input<'notices.change'>,
): Output<'notices.change'> {
  const asked = input.eventPath;
  const slot = state.mine.find(
    (s) => (s.eventPath === asked || s.eventPath.endsWith(`/${asked}`)) && s.change !== undefined,
  );
  if (slot === undefined) throw new ApiError('NOT_AUTHORIZED');
  const side = { startsAt: slot.startsAt, endsAt: slot.endsAt, room: slot.location.room };
  return { courseCode: slot.courseCode, title: slot.title, was: side, now: side, released: false };
}

export function myRecords(): Output<'reports.myRecords'> {
  return {
    url: 'https://records.example.invalid/my-records.csv',
    fileName: 'my-records.csv',
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  };
}

const OFFERING_PATH = /^orgs\/[\w-]+\/units\/([\w-]+)\/offerings\/[\w-]+$/;

/** The mock course of every offering: one the worker's department teaches this term (R-EXM-046). */
const MOCK_COURSE = 'CS 210';

/** The mock of `enrolment.status`: the same refusals as the confirm, and the course by name. */
export function enrolmentStatus(
  state: MockState,
  input: Input<'enrolment.status'>,
): Output<'enrolment.status'> {
  const m = OFFERING_PATH.exec(input.offeringPath);
  if (m === null || input.termId === '') throw new ApiError('INVALID_INPUT');
  if (!UNITS.some((u) => u.id === m[1])) throw new ApiError('NOT_AUTHORIZED');
  const confirmed = state.confirmedOfferings.has(`${input.offeringPath}/${input.termId}`);
  return { course: MOCK_COURSE, termLabel: 'Spring 2027', confirmed };
}

/** The mock of R-EXM-045: only the worker's own departments, once; a repeat says `existing`. */
export function enrolmentConfirm(
  state: MockState,
  input: Input<'enrolment.confirm'>,
): Output<'enrolment.confirm'> {
  const m = OFFERING_PATH.exec(input.offeringPath);
  if (m === null || input.termId === '') throw new ApiError('INVALID_INPUT');
  if (!UNITS.some((u) => u.id === m[1])) throw new ApiError('NOT_AUTHORIZED');
  const key = `${input.offeringPath}/${input.termId}`;
  const existing = state.confirmedOfferings.has(key);
  state.confirmedOfferings.add(key);
  return { existing };
}
