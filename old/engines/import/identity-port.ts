import {
  closeMembership,
  deriveHostsFromSchedule,
  setGradingDefault,
  upsertPeopleFromRoster,
} from '../identity';
import type { IdentityPort } from './ports';

/** The real Identity wiring: every membership write goes through the Identity engine. */
export const identityPort: IdentityPort = {
  upsertRoster: upsertPeopleFromRoster,
  deriveHosts: deriveHostsFromSchedule,
  closeWorker: (ctx, unitPath, personId, termId, deps) =>
    closeMembership(ctx, unitPath, personId, { role: 'worker', termId }, deps),
  setGradingDefault,
};
