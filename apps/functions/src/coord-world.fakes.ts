import type { Ctx } from '@scheduler/engine-identity';
import {
  DAY,
  EVENT_PATH,
  NOW,
  ORG,
  UNIT_PATH,
  iso,
  ledgerOf,
  personOf,
  slotPath,
} from './api-world.fakes';
import { makeApi } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

export const ADMIN: Ctx = { orgId: ORG, pid: 'a1', oa: false, units: { u1: ['unit_admin'] } };
export const REQUESTS = `${UNIT_PATH}/overcapRequests`;

export const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('expected failure');
};

/** One unit with two workers, people documents, a coordinator session and an org with terms. */
export function coordWorld(workers: string[] = ['w1', 'w2']): ApiWorld {
  const w = makeApi(workers, 2);
  w.ctx = ADMIN;
  for (const pid of [...workers, 'a1'])
    w.store.seed(personOf(pid), {
      displayName: `Name ${pid}`,
      status: 'active',
      emailLower: `${pid}@x.test`,
    });
  w.store.seed(`orgs/${ORG}/terms/t1`, { startsOn: '2027-01-20', endsOn: '2027-05-14' });
  return w;
}

export const asTrial = (w: ApiWorld) =>
  w.store.seed(`orgs/${ORG}`, {
    slug: 'a',
    status: 'active',
    kind: 'trial',
    trialEndsAt: '2027-04-01T06:59:00.000Z',
  });

/** A pending over-20 request of `pid` for slot 1, as the engine stores it. */
export function seedRequest(
  w: ApiWorld,
  id: string,
  pid = 'w1',
  over: Record<string, unknown> = {},
) {
  w.store.seed(`${REQUESTS}/${id}`, {
    personId: pid,
    slotPath: slotPath(1),
    unitId: 'u1',
    eventId: 'e1',
    weekKey: '2027-W10',
    requestedMinutes: 90,
    origin: 'claim',
    reasonCode: 'no_grading_assigned',
    state: 'pending',
    workerConfirmed: true,
    confirmedMaxGradingMinutes: 600,
    confirmationTextVersion: 'worker-v1',
    otherCampusJob: 'no',
    coordinatorConfirmed: false,
    coordinatorTextVersion: null,
    createdAt: iso(NOW - DAY),
    expiresAt: iso(NOW + DAY),
    reminderAt: iso(NOW),
    reminderSent: false,
    decidedBy: null,
    decidedAt: null,
    endReason: null,
    approvedAt: null,
    version: 1,
    ...over,
  });
}

/** The week ledger of `pid` with the given per-unit allocations and slot entries. */
export function seedLedger(
  w: ApiWorld,
  pid: string,
  allocatedByUnit: Record<string, number>,
  entries: { unitId: string; minutes: number }[] = [],
  week = '2027-W10',
) {
  w.store.seed(ledgerOf(pid, week), {
    allocatedByUnit,
    workMinutes: entries.reduce((n, e) => n + e.minutes, 0),
    entries: entries.map((e, i) => ({
      slotPath: `orgs/${ORG}/units/${e.unitId}/events/x${i}/slots/s1`,
      unitId: e.unitId,
      minutes: e.minutes,
    })),
    version: 1,
  });
}

export const auditOf = (w: ApiWorld) =>
  w.store.paths(`orgs/${ORG}/audit/`).map((p) => w.store.at(p) as Record<string, unknown>);
export { DAY, EVENT_PATH, NOW, ORG, UNIT_PATH };
