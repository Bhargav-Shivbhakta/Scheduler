export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export { AttendanceError, isAttendanceError } from './errors';
export type { AttendanceErrorCode } from './errors';
export { currentCode } from './current-code';
export type { CodeView } from './current-code';
export { checkIn } from './check-in';
export type { CheckinResult } from './check-in';
export { hostConfirm } from './host-confirm';
export { contest, correct } from './contest';
export { recordNoCheckIn } from './no-check-in';
export type { CloseOutResult as WorkerCloseOutResult } from './no-check-in';
export { closeOutAttendance, CLOSE_OUT_SCHEDULE } from './close-out';
export type {
  CloseOutLimits,
  CloseOutLog,
  CloseOutResult,
  CloseOutSource,
  DuePage,
  DueWorker,
} from './close-out';
export { readEventCheckins, unwrapRead } from './admin-reads';
export { readOwnCheckin } from './own-reads';
export type { OwnCheckin } from './own-reads';
export type { CheckinRow, ReadResult } from './admin-reads';
export { allowAttendanceField } from './trail';
export { parseQrPayload } from './code';
export {
  ATTENDANCE_CATEGORY,
  CLOSE_OUT_DELAY_MS,
  CONFIRM_REASONS,
  CONFIRM_WINDOW_MS,
  CONTEST_WINDOW_MS,
  CONTEST_REASONS,
  CORRECTION_OUTCOMES,
  CORRECTION_REASONS,
} from './types';
export type { CheckinDoc, CheckinMethod, CheckinStatus } from './types';
export type { AttendanceDeps, CodeKey, CodeKeyPort, CodeKeys } from './ports';
