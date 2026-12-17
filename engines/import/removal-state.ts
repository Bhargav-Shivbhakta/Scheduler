import { removalStatePath } from './paths';
import type { ImportDeps } from './ports';
import { audit, event } from './trail';

/** After this many failed runs in a row a unit's due removals are blocked (T-61 (6)). */
export const MAX_REMOVAL_FAILURES = 3;

interface StateDoc {
  readonly failures: number;
  readonly blocked: boolean;
}

interface At {
  readonly orgId: string;
  readonly unitId: string;
  readonly termId: string;
}

/** True when this unit and term's due removals were blocked after repeated failures. */
// @rule R-IMP-023
export function removalsBlocked(deps: ImportDeps, at: At): Promise<boolean> {
  return deps.runtime.transact(async (s) => {
    const state = await s.tx.get<StateDoc>(removalStatePath(at.orgId, at.unitId, at.termId));
    return state?.blocked === true;
  });
}

/**
 * Counts one failed run for this unit and term. The third in a row blocks it, with an audit
 * entry and an ops event, so other units keep running. Returns true when it is now blocked.
 */
// @rule R-IMP-023
export function recordRemovalFailure(deps: ImportDeps, at: At): Promise<boolean> {
  return deps.runtime.transact(async (s) => {
    const path = removalStatePath(at.orgId, at.unitId, at.termId);
    const failures = ((await s.tx.get<StateDoc>(path))?.failures ?? 0) + 1;
    const blocked = failures >= MAX_REMOVAL_FAILURES;
    s.tx.set(path, { ...at, failures, blocked, updatedAt: s.now().toISOString() });
    if (blocked) {
      const target = `orgs/${at.orgId}/units/${at.unitId}`;
      await audit(s, at.orgId, {
        actorId: 'system',
        action: 'import.removalsBlocked',
        target,
        after: { termId: at.termId, failures },
        id: `blocked-${at.unitId}-${at.termId}`,
      });
      await event(
        s,
        at.orgId,
        'import.removalsBlocked',
        { ...at },
        `blocked-${at.unitId}-${at.termId}`.slice(0, 64),
      );
    }
    return blocked;
  });
}

/** A run that worked ends the streak of failures (a blocked unit stays blocked until ops clears it). */
export function clearRemovalFailures(deps: ImportDeps, at: At): Promise<void> {
  return deps.runtime.transact(async (s) => {
    const path = removalStatePath(at.orgId, at.unitId, at.termId);
    const state = await s.tx.get<StateDoc>(path);
    if (state !== undefined && !state.blocked) s.tx.delete(path);
  });
}
