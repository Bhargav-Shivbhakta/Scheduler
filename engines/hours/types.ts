/** One slot's work in a week. `minutes` is the slot's credit minutes. */
export interface LedgerEntry {
  readonly slotPath: string;
  readonly unitId: string;
  readonly minutes: number;
}

/**
 * `orgs/{o}/people/{p}/ledgers/{weekKey}` (T-17 names): allocated minutes per unit, the work
 * minutes (always the sum of `entries`, R-HRS-016) and a version that grows on every write.
 * A missing document means an empty week (`EMPTY_LEDGER`, version 0).
 */
export interface LedgerDoc {
  readonly allocatedByUnit: Readonly<Record<string, number>>;
  readonly workMinutes: number;
  readonly entries: readonly LedgerEntry[];
  readonly version: number;
}

export const EMPTY_LEDGER: LedgerDoc = {
  allocatedByUnit: {},
  workMinutes: 0,
  entries: [],
  version: 0,
};

export const MAX_ENTRIES = 50;
export const MAX_ENTRY_MINUTES = 10_080;
export const MAX_UNITS_PER_WEEK = 50;
export const MAX_UNIT_MEMBERS = 500;

/** Fixed reasons for an allocation change (never free text). */
export const ALLOCATION_REASONS = ['planned_grading', 'workload_change', 'correction'] as const;
export type AllocationReason = (typeof ALLOCATION_REASONS)[number];
/** Recorded when an approval lowers the allocation (flow 10). */
export const APPROVAL_REASON = 'over_limit_approval';

/** The retention category of every audit entry this engine writes. */
export const HOURS_CATEGORY = 'hours';
