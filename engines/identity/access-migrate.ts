import { endExclusive } from './access-time';
import type { WorkerAccess } from './types';

/** One existing worker membership, with what the latest roster it appears on says. */
export interface MigrationRow {
  readonly membershipPath: string;
  readonly hasWindow: boolean;
  readonly createdAt: string;
  /** The latest term roster the worker appears on, and the access end the unit set for it. */
  readonly latestTerm: { readonly termId: string; readonly endsOn: string } | null;
}

export interface MigrationPlan {
  readonly fills: readonly {
    readonly membershipPath: string;
    readonly workerAccess: WorkerAccess;
  }[];
  /** Rows the migration refuses and lists for the CTO; it never guesses a date. */
  readonly refused: readonly string[];
}

/**
 * Plans the window of existing worker memberships (P-49 migration): the end comes from the latest
 * term roster the worker is on. A worker on no roster, or on a term with no access end, is
 * refused and listed; nothing is guessed. Memberships that already have a window are left alone.
 */
// @rule R-ACC-030
export function planAccessMigration(rows: readonly MigrationRow[], zone: string): MigrationPlan {
  const fills: MigrationPlan['fills'][number][] = [];
  const refused: string[] = [];
  for (const row of rows) {
    if (row.hasWindow) continue;
    if (row.latestTerm === null) {
      refused.push(row.membershipPath);
      continue;
    }
    fills.push({
      membershipPath: row.membershipPath,
      workerAccess: {
        startsAt: row.createdAt,
        endsAt: endExclusive(row.latestTerm.endsOn, zone),
        kind: 'term',
        termIds: [row.latestTerm.termId],
        setBy: 'import',
        noticeSentFor: null,
      },
    });
  }
  return { fills, refused };
}
