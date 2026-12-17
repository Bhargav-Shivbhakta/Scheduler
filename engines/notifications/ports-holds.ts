/**
 * A legal hold, as the retention sweep needs it: it holds every notification record of its
 * `category`, of its `subjectId` (the recipient), or, when more are given, only records matching
 * all. A hold with neither holds everything.
 */
export interface OutboxHold {
  readonly category?: string;
  readonly subjectId?: string;
  /** Narrows the hold to the messages of one unit. */
  readonly unitId?: string;
}

export interface HoldPort {
  /** Every legal hold in force for the organization. Rejects when they cannot be read. */
  holdsOf(orgId: string): Promise<readonly OutboxHold[]>;
}
