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
export type { RemovalOutcome } from './remove-person';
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
export { RATE_LIMIT_ATTEMPTS, RATE_LIMIT_WINDOW_MS } from './rate-limit';
export { eligibleAmong, MAX_ELIGIBILITY_SLOTS, readOnlyHours } from './eligible';
export type { EligibilityReader } from './eligible';
export { findWorkerSlot, moveWorkerSlot } from './set-attendance';
export { MAX_CLOSE_OUT_ATTEMPTS, noteCloseOutFailure } from './close-out-block';
export type { CloseOutNote } from './close-out-block';
export type { AttendanceState, WorkerSlot } from './set-attendance';
