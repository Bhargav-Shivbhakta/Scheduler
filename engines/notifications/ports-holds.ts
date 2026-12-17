/**
 * A legal hold, as the retention sweep needs it: it holds every notification record of its
 * `category`, of its `subjectId` (the recipient), or, when both are given, only records matching
 * both. A hold with neither holds everything.
 */
export interface OutboxHold {
  readonly category?: string;
  readonly subjectId?: string;
}

export interface HoldPort {
  /** Every legal hold in force for the organization. Rejects when they cannot be read. */
  holdsOf(orgId: string): Promise<readonly OutboxHold[]>;
}
