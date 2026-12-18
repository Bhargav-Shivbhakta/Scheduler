export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export { HoursError, isHoursError } from './errors';
export type { HoursErrorCode } from './errors';
export { addWork, moveWork, removeWork, restoreApprovalAllocation } from './work';
export type { MoveResult, WorkResult } from './work';
export { excludeWork, includeWork } from './exclusion';
export type { ExclusionResult } from './exclusion';
export { allocationFor, setAllocation } from './allocation';
export type { AllocationResult } from './allocation';
export { lowerAllocationForApproval } from './approval';
export type { ApprovalInput, ApprovalRefusal, ApprovalResult } from './approval';
export { previewApproval, previewForUnit } from './approval-preview';
export type { ApprovalPreview, UnitApprovalView } from './approval-preview';
export { ledgerView } from './view';
export { readOwnWeek, readUnitHours } from './reads';
export type { OwnWeek, UnitHours, UnitHoursRow } from './reads';
export { allowHoursField } from './trail';
export {
  ALLOCATION_REASONS,
  APPROVAL_REASON,
  HOURS_CATEGORY,
  MAX_UNIT_MEMBERS,
  RESTORE_REASON,
} from './types';
export type { AllocationReason, LedgerDoc, LedgerEntry, SnapshotItem } from './types';
export type { HoursDeps, HoursListDeps, HoursListTx, HoursTx, TrailDeps, WorkDeps } from './ports';
