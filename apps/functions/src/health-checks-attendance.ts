import { expireSubstitutions } from '@scheduler/engine-attendance';
import type { SubstitutionSource } from '@scheduler/engine-attendance';
import type { CheckPort } from '@scheduler/engine-health';
import { realSubstitutionSource } from './attendance-source';
import { realBookingRuntime } from './booking-wiring';
import { inOrg, sweeperCheck } from './health-sweeper';

export const substitutionsIn = (orgId: string, all: SubstitutionSource): SubstitutionSource => ({
  async dueSubstitutions(now, after, limit) {
    const page = await all.dueSubstitutions(now, after, limit);
    return { ...page, paths: page.paths.filter((p) => inOrg(orgId, p)) };
  },
});

/** H-12: a substitution past `expiresAt` still pending is expired by Attendance's own function (it decides nothing). */
export const expiredSubstitutionsCheck = (): CheckPort =>
  sweeperCheck('H-12', async (orgId, now) => {
    const source = substitutionsIn(orgId, realSubstitutionSource());
    const out = await expireSubstitutions(source, realBookingRuntime(), now);
    return { checked: out.checked, fixed: out.done, failed: out.failed };
  });
