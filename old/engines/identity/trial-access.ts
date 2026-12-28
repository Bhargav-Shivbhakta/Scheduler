import { TrialRefusal } from './trial-errors';
import type { OrgDoc, UnitRole, WorkerAccess } from './types';

/**
 * A trial worker's access window is the trial itself: from its start to its end. The session
 * drops a worker role that has no readable window (R-ACC-034, fail closed), so every worker the
 * tester admin writes carries this one. The end is the trial end, so access ends with the trial.
 */
// @rule R-ACC-021
export function trialWorkerAccess(org: OrgDoc, at: string): WorkerAccess {
  const ends = org.trialEndsAt instanceof Date ? org.trialEndsAt.toISOString() : undefined;
  const starts = org.trialStartsAt instanceof Date ? org.trialStartsAt.toISOString() : at;
  if (ends === undefined || ends <= starts) throw new TrialRefusal('ORG_INACTIVE');
  return {
    startsAt: starts,
    endsAt: ends,
    kind: 'term',
    termIds: [],
    setBy: 'coordinator',
    noticeSentFor: null,
  };
}

/** The membership field for a role list: the window for a worker, nothing for the others. */
export const accessFor = (
  roles: readonly UnitRole[],
  access: WorkerAccess,
): { workerAccess?: WorkerAccess } => (roles.includes('worker') ? { workerAccess: access } : {});
