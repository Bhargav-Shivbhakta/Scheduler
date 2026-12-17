import { deriveHostsFromSchedule, releaseOnRemoval, upsertPeopleFromRoster } from '../identity';
import { ImportError } from './errors';
import type { IdentityPort } from './ports';

/**
 * The real Identity wiring. Closing a membership uses `releaseOnRemoval`, which Import only
 * calls for a person whose membership holds nothing but the worker role (see removal.ts).
 */
export const identityPort: IdentityPort = {
  upsertRoster: upsertPeopleFromRoster,
  deriveHosts: deriveHostsFromSchedule,
  closeWorker: releaseOnRemoval,
  setGradingDefault: () =>
    Promise.reject(
      new ImportError('NOT_WIRED', 'Setting the grading default needs Identity support first.'),
    ),
};
