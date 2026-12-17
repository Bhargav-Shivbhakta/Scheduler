/** One slot's work in a week. `minutes` is the slot's credit minutes. */
export interface LedgerEntry {
  readonly slotPath: string;
  readonly unitId: string;
  readonly minutes: number;
  /** Set when an over-limit approval lowered this unit's allocation for the slot (R-HRS-049). */
  readonly approval?: Approval;
  /**
   * Set while the slot's minutes are out of the week because no check-in was recorded (P-52). The
   * entry is kept so a correction puts back exactly what was taken out (R-HRS-071).
   */
  readonly excluded?: typeof EXCLUDED_NO_SHOW;
}

/** The only reason an entry is excluded from `workMinutes`. */
export const EXCLUDED_NO_SHOW = 'no_show';

/**
 * What an over-limit approval did to the unit's allocation: how much it took off, what the
 * allocation was before, and when (epoch ms). Releasing or moving the slot out of the week adds
 * back only `reducedByMinutes`, capped by `priorMinutes` and the soft limit (R-HRS-049).
 */
export interface Approval {
  readonly reducedByMinutes: number;
  readonly priorMinutes: number;
  readonly approvedAt: number;
}

/** One unit's allocation as snapshotted when a week's ledger is first written (R-HRS-047). */
export interface SnapshotItem {
  readonly unitId: string;
  readonly allocatedMinutes: number;
}

/**
 * `orgs/{o}/people/{p}/ledgers/{weekKey}` (T-17 names): allocated minutes per unit, the work
 * minutes (always the sum of the counted, not excluded, `entries`, R-HRS-070) and a version that grows on every write.
 * A missing document means an empty week (`EMPTY_LEDGER`, version 0).
 */
export interface LedgerDoc {
  readonly allocatedByUnit: Readonly<Record<string, number>>;
  readonly workMinutes: number;
  readonly entries: readonly LedgerEntry[];
  readonly version: number;
  /** When a unit admin last set each unit's allocation (epoch ms); absent until one did. */
  readonly adminSetAt?: Readonly<Record<string, number>>;
  /** Set when a correction put allocated plus work over the soft limit (R-HRS-048). */
  readonly overSoftLimit?: true;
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
/** Recorded when releasing an approved slot restores the allocation (R-HRS-049). */
export const RESTORE_REASON = 'approval_released';

/** The retention category of every audit entry this engine writes. */
export const HOURS_CATEGORY = 'hours';
