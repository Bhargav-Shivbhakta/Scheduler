import {
  confirmNotRun,
  contestLate,
  decideLate,
  amendWalkIn,
  decideSubstitution,
  extendWindow,
  readWindow,
  requestSubstitute,
  unconfirm,
  walkInCandidates,
} from '@scheduler/engine-attendance';
import type { WalkInDirectory } from '@scheduler/engine-attendance';
import { deps, fields, ownRecordSession, session, text } from './attendance-request';
import type { AttendanceRuntimes } from './attendance-request';

const one = (data: unknown, key: string) => text(fields(data, [key])[key]);

/** Callable `attendance.extend`: a host extends the check-in window once by 10 minutes. */
export async function attendanceExtend(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  return extendWindow(await session(raw, rt), one(data, 'eventPath'), deps(rt));
}

/** Callable `attendance.window`: a host or assignee reads the window state. */
export async function attendanceWindow(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  return readWindow(await session(raw, rt), one(data, 'eventPath'), deps(rt));
}

/** Callable `attendance.unconfirm`: the host undoes a Mark present within 10 seconds. */
export async function attendanceUnconfirm(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  return unconfirm(await session(raw, rt), one(data, 'checkinPath'), deps(rt));
}

/** Callable `attendance.confirmNotRun`: a host or unit admin settles a not-run event. */
export async function attendanceConfirmNotRun(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(raw, rt);
  const r = fields(data, ['eventPath', 'personIds', 'outcome', 'reasonCode']);
  const e = text(r['eventPath']);
  return confirmNotRun(ctx, e, r['personIds'], r['outcome'], r['reasonCode'], deps(rt));
}

/** Callable `attendance.contestLate`: a worker asks once for a correction of a late mark. */
export async function attendanceContestLate(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  const r = fields(data, ['checkinPath', 'reasonCode']);
  return contestLate(
    await ownRecordSession(raw, rt),
    text(r['checkinPath']),
    r['reasonCode'],
    deps(rt),
  );
}

/** Callable `attendance.decideLate`: a unit admin decides a late-mark request. */
export async function attendanceDecideLate(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(raw, rt);
  const r = fields(data, ['checkinPath', 'outcome']);
  return decideLate(ctx, text(r['checkinPath']), r['outcome'], deps(rt));
}

/** Callable `attendance.walkInCandidates`: a host searches the unit's ISAs by name. */
export async function attendanceWalkInCandidates(
  raw: unknown,
  data: unknown,
  rt: AttendanceRuntimes,
  directory: WalkInDirectory,
) {
  const ctx = await session(raw, rt);
  const r = fields(data, ['eventPath', 'query']);
  return walkInCandidates(ctx, text(r['eventPath']), r['query'], { ...deps(rt), directory });
}

/** Callable `attendance.requestSubstitute`: a host records a walk-in (four keys only). */
export async function attendanceRequestSubstitute(
  raw: unknown,
  data: unknown,
  rt: AttendanceRuntimes,
) {
  return requestSubstitute(await session(raw, rt), data, deps(rt));
}

/** Callable `attendance.decideSubstitution`: the department coordinator decides a walk-in. */
export async function attendanceDecideSubstitution(
  raw: unknown,
  data: unknown,
  rt: AttendanceRuntimes,
) {
  const ctx = await session(raw, rt);
  const r = fields(data, ['subPath', 'decision', 'originalAbsent', 'reasonCode']);
  const path = text(r['subPath']);
  return decideSubstitution(
    ctx,
    path,
    r['decision'],
    r['originalAbsent'],
    r['reasonCode'],
    deps(rt),
  );
}

/** Callable `attendance.amendWalkIn` (`walkIns.amend`): the coordinator reverses an "absent" outcome. */
export async function attendanceAmendWalkIn(raw: unknown, data: unknown, rt: AttendanceRuntimes) {
  const ctx = await session(raw, rt);
  const r = fields(data, ['subPath', 'reasonCode']);
  return amendWalkIn(ctx, text(r['subPath']), r['reasonCode'], deps(rt));
}
