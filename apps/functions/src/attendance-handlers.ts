import {
  AttendanceError,
  checkIn,
  closeOutAttendance,
  contest,
  correct,
  currentCode,
  hostConfirm,
  isAttendanceError,
  readEventCheckins,
  unwrapRead,
} from '@scheduler/engine-attendance';
import type { AttendanceErrorCode, CloseOutSource } from '@scheduler/engine-attendance';
import type { BookingRuntime } from '@scheduler/engine-booking';
import { deps, fields, ownRecordSession, session, text } from './attendance-request';
import type { AttendanceRuntimes } from './attendance-request';
import { bookingCallableCode } from './booking-handlers';

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  RECORD_INVALID: 'internal',
  CODE_INVALID: 'failed-precondition',
  RATE_LIMITED: 'resource-exhausted',
  NOT_ASSIGNED: 'failed-precondition',
  ALREADY_CHECKED_IN: 'failed-precondition',
  WINDOW_CLOSED: 'failed-precondition',
  NOT_CONTESTABLE: 'failed-precondition',
  ALREADY_DECIDED: 'failed-precondition',
  CORRECTION_DECIDED: 'failed-precondition',
  DECIDER_UNKNOWN: 'unavailable',
  KEY_INVALID: 'internal',
  BUSY_RETRY: 'aborted',
  CHECKIN_NOT_OPEN: 'failed-precondition',
  CHECKIN_CLOSED: 'failed-precondition',
  ALREADY_EXTENDED: 'failed-precondition',
  EXTENSION_NOT_POSSIBLE: 'failed-precondition',
  UNDO_EXPIRED: 'failed-precondition',
  WALKIN_NOT_ELIGIBLE: 'failed-precondition',
  ENROLMENT_CONFIRMATION_REQUIRED: 'failed-precondition',
  SUBSTITUTION_EXISTS: 'already-exists',
} as const satisfies Record<AttendanceErrorCode, string>;

/**
 * Maps an engine error to a callable error. A wrong code, a stored-record failure or an unusable
 * key never shows more than a plain sentence (no code, key or record contents).
 */
export function attendanceCallableCode(error: unknown) {
  if (isAttendanceError(error)) {
    const hidden = error.code === 'RECORD_INVALID' || error.code === 'KEY_INVALID';
    const message = hidden ? 'Something went wrong. Try again.' : error.message;
    // Times and counts only, never a person (R-API-053).
    const details = hidden || error.details === undefined ? {} : { details: { ...error.details } };
    return { code: CODES[error.code], message, appCode: error.code, ...details };
  }
  return bookingCallableCode(error);
}

export type { AttendanceRuntimes } from './attendance-request';

/** Callable `attendance.code`: a host's view of one worker's personal code (R-CHK-003). */
export async function attendanceCode(rawToken: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(rawToken, rt);
  const r = fields(data, ['eventPath', 'personId']);
  return currentCode(ctx, text(r['eventPath']), text(r['personId']), deps(rt));
}

/** Callable `attendance.checkIn`: a worker enters their own code. */
export async function attendanceCheckIn(rawToken: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(rawToken, rt);
  const r = fields(data, ['eventPath', 'code']);
  return checkIn(ctx, text(r['eventPath']), r['code'], deps(rt));
}

/** Callable `attendance.confirm`: a host's "Mark present", with a fixed reason code. */
export async function attendanceConfirm(rawToken: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(rawToken, rt);
  const r = fields(data, ['eventPath', 'personIds', 'reasonCode']);
  return hostConfirm(ctx, text(r['eventPath']), r['personIds'], r['reasonCode'], deps(rt));
}

/**
 * Callable `attendance.contest` (C2): a worker asks for a correction with `{checkinPath, reason}`,
 * a fixed reason code. The answer is the record's path and the date an admin should decide by.
 */
// @rule R-API-018
export async function attendanceContest(rawToken: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await ownRecordSession(rawToken, rt);
  const r = fields(data, ['checkinPath', 'reason']);
  const path = text(r['checkinPath']);
  const doc = await contest(ctx, path, r['reason'], deps(rt));
  const decideBy = doc.contest?.decideBy;
  if (decideBy === undefined)
    throw new AttendanceError('RECORD_INVALID', 'The record is not valid.');
  return { checkinPath: path, decideBy };
}

/** Callable `attendance.correct`: a unit admin decides a request. */
export async function attendanceCorrect(rawToken: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(rawToken, rt);
  const r = fields(data, ['checkinPath', 'outcome', 'reasonCode']);
  return correct(ctx, text(r['checkinPath']), r['outcome'], r['reasonCode'], deps(rt));
}

/** Callable `attendance.checkins`: a unit admin's audited read of one event (T-41). */
export async function attendanceCheckins(rawToken: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(rawToken, rt);
  const path = text(fields(data, ['eventPath'])['eventPath']);
  return unwrapRead(await rt.booking.transact((scope) => readEventCheckins(ctx, path, scope)));
}

/** The scheduled close-out (R-CHK-015). */
export function runCloseOut(source: CloseOutSource, runtime: BookingRuntime, now: Date) {
  return closeOutAttendance(source, runtime, now);
}
