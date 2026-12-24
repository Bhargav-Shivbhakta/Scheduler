export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export { BookingError, isBookingError } from './errors';
export type { BookingErrorCode } from './errors';
export { claimSlot } from './claim';
export type { SlotResult } from './claim';
export { releaseSlot } from './release';
export { holdSlot } from './hold';
export type { HoldResult } from './hold';
export { applyEventChange, CHANGE_CONSUMER } from './change';
export type { ChangeDeps, ChangeOutcome } from './change';
export { releaseAllForPerson } from './remove-person';
export type { ReleaseFrom, RemovalOutcome } from './remove-person';
export { createSlotPort } from './slot-port';
export { createBookingPort } from './busy-port';
export { createBookingRecord } from './record';
export type { ImportedBooking } from './record';
export { canTransition, requireTransition, TRANSITIONS } from './lifecycle';
export { allowBookingField } from './trail';
export { MAX_RETRIES } from './retry';
export { BOOKING_CATEGORY, RELEASE_REASONS, SLOT_STATES } from './types';
export type {
  AssignmentDoc,
  BookedSlot,
  BookingDoc,
  DropDoc,
  ReleaseReason,
  SlotDoc,
  SlotState,
} from './types';
export type { BookingRuntime, BookingTx, SnapshotReader, TxScope } from './ports';
export { readEventAssignments, readUnitDrops, unwrapRead } from './admin-reads';
export type {
  AssignmentRow,
  DropPage,
  DropQuery,
  DropRow,
  ReadDeps,
  ReadResult,
} from './admin-reads';
export { readOwnShifts, readSlotShift } from './shift-reads';
export type { OwnShift, SlotShift } from './shift-reads';
export { claimAny } from './claim-any';
export { holdEndedEvent } from './overcap/hold-ended';
export { clearLapsedHold, sweepLapsedHolds } from './clear-holds';
export type { ClearOutcome, HeldSlotSource } from './clear-holds';
export { HOST_VIEW, readHostSlots } from './host-reads';
export type { HostSlotRow, HostSlotState } from './host-reads';
export { RATE_LIMIT_ATTEMPTS, RATE_LIMIT_WINDOW_MS } from './rate-limit';
export { requestOverCap } from './overcap/create';
export type { RequestResult } from './overcap/create';
export { confirmOverCap } from './overcap/confirm';
export { withdrawOverCap } from './overcap/withdraw';
export type { RequestEnd } from './overcap/withdraw';
export { decideOverCap } from './overcap/decide';
export type { DecisionResult } from './overcap/decide';
export { getOverCapRequest, listOverCapRequests } from './overcap/reads';
export type { ReadOptions, RequestPage, RequestQuery, RequestView } from './overcap/reads';
export { setOverCapSwitch } from './overcap/switch';
export type { SwitchResult } from './overcap/switch';
export { sweepOverCapRequests } from './overcap/sweep';
export type { SweepCursor, SweepFailure, SweepOutcome } from './overcap/sweep';
export { DECLINE_REASONS, REQUEST_REASONS, REQUEST_STATES, VOID_REASONS } from './overcap/types';
export type {
  DeclineReason,
  PendingRef,
  RequestDoc,
  RequestReason,
  RequestState,
  VoidReason,
} from './overcap/types';
export {
  APPROVED_WORKER_TEXT,
  COORDINATOR_CONFIRMATION_TEXT,
  COORDINATOR_TEXT_VERSION,
  NOT_APPROVABLE_TEXT,
  OTHER_JOB_NOTE,
  SWITCH_OFF_COORDINATOR_TEXT,
  SWITCH_OFF_WORKER_TEXT,
  TOO_LATE_TEXT,
  TOO_LOW_COORDINATOR_TEXT,
  TOO_LOW_WORKER_TEXT,
  WORKER_CONFIRMATION_TEXT,
  WORKER_TEXT_VERSION,
} from './overcap/text';
export { eligibilityFor, eligibleAmong, MAX_ELIGIBILITY_SLOTS, readOnlyHours } from './eligible';
export type { EligibilityAnswer, EligibilityReader } from './eligible';
export {
  confirmEnrolment,
  confirmationPathOf as enrolmentConfirmationPath,
  ENROL_CATEGORY,
  ENROL_TEXT_VERSION,
} from './enrol-confirm';
export type { ConfirmResult } from './enrol-confirm';
export { confirmEnrolmentFor } from './enrol-confirm-for';
export { enrolmentStatusFor } from './enrol-status';
export type { EnrolmentStatus } from './enrol-status';
export {
  findWorkerSlot,
  moveWorkerSlot,
  setCheckInClose,
  settleWorkerSlot,
} from './set-attendance';
export { backfillCheckInCloses } from './migrate-close';
export { MAX_CLOSE_OUT_ATTEMPTS, noteCloseOutFailure } from './close-out-block';
export type { CloseOutNote } from './close-out-block';
export type { AttendanceState, WorkerSlot } from './set-attendance';
export { checkWalkIn, reassignSlot } from './substitute';
export type { WalkInVerdict } from './substitute';
export { releasedByChange, markerOf as releasedByChangePath } from './released-by-change';
export type { ReleasedNote } from './released-by-change';
