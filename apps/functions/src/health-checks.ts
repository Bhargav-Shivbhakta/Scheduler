import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { sweepLapsedHolds } from '@scheduler/engine-booking';
import type { HeldSlotSource } from '@scheduler/engine-booking';
import { sweepStuckChanges } from './booking-sweeper';
import type { SweepSource } from './booking-sweeper';
import type { CheckPort } from '@scheduler/engine-health';
import { realBookingRuntime } from './booking-wiring';
import { realHeldSlotSource } from './hold-source';
import { realSweepSource } from './sweep-source';
import { closeExpiredJob } from './access-jobs';
import type { AccessRuntimes } from './access-handlers';
import type { AccessSource } from './access-source';
import { firestoreAccessSource } from './access-source-firestore';
import { expiredSubstitutionsCheck } from './health-checks-attendance';
import { inOrg, sweeperCheck } from './health-sweeper';
import { realRuntime } from './wiring';

const heldIn = (orgId: string, all: HeldSlotSource): HeldSlotSource => ({
  async *heldSlots() {
    for await (const path of all.heldSlots()) if (inOrg(orgId, path)) yield path;
  },
});

const changesIn = (orgId: string, all: SweepSource): SweepSource => ({
  async changing() {
    return (await all.changing()).filter((r) => inOrg(orgId, r.path));
  },
  domainEventFor: (path, version) => all.domainEventFor(path, version),
});

const endedIn = (orgId: string, all: AccessSource): AccessSource => ({
  ...all,
  async ended(nowIso, limit, after) {
    const page = await all.ended(nowIso, limit, after);
    return { ...page, rows: page.rows.filter((r) => inOrg(orgId, r.unitPath)) };
  },
});

function accessRuntimes(orgId: string): AccessRuntimes {
  if (getApps().length === 0) initializeApp();
  return {
    identity: realRuntime(),
    booking: realBookingRuntime(),
    source: endedIn(orgId, firestoreAccessSource(getFirestore())),
  };
}

/** The checks that have an adapter. The rest are listed as `not_wired` in the run report. */
export function wiredChecks(): readonly CheckPort[] {
  return [
    sweeperCheck('H-01', async (orgId) => {
      const out = await sweepLapsedHolds(heldIn(orgId, realHeldSlotSource()), realBookingRuntime());
      return {
        checked: out.cleared + out.failed.length,
        fixed: out.cleared,
        failed: out.failed.length,
      };
    }),
    sweeperCheck('H-09', async (orgId, now) => {
      const out = await sweepStuckChanges(
        changesIn(orgId, realSweepSource()),
        realBookingRuntime(),
        now,
      );
      return {
        checked: out.retried + out.failed + out.missing,
        fixed: out.retried,
        failed: out.failed,
      };
    }),
    sweeperCheck('H-11', async (orgId, now) => {
      const out = await closeExpiredJob(accessRuntimes(orgId), () => now);
      return {
        checked: out.closed + out.skipped + out.failed + out.blocked,
        fixed: out.closed,
        failed: out.failed + out.blocked,
      };
    }),
    expiredSubstitutionsCheck(),
  ];
}
