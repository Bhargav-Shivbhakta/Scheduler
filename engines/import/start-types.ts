import type { Counts, Staged } from './types';

export const EMPTY: Counts = {
  rows: 0,
  staged: 0,
  offerings: 0,
  merged: 0,
  people: 0,
  busyOnly: 0,
};

export interface Begun {
  /** A `hosts` file has nothing to review: it is finished when it has been read. */
  readonly finished?: boolean;
  readonly importId: string;
  readonly orgId: string;
  readonly unitId: string;
  readonly refused: string | null;
  readonly chunks: Staged[][];
  readonly issues: number;
  readonly counts: Counts;
}
