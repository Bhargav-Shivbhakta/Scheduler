import type { Ctx } from '../identity';
import {
  CLOSES,
  MIN,
  OPEN_ACCESS,
  ORG,
  START,
  UNIT,
  UNIT_PATH,
  iso,
  ledgerOf,
  slotPath,
} from './testing.fakes';
import { windowPath } from './testing.fakes';
import type { World } from './testing.fakes';
import type { FakeStore } from './testing.store.fakes';

/** The event's window document as Attendance writes it, with `over` applied. */
export const windowDoc = (over: Record<string, unknown> = {}) => ({
  eventId: 'e1',
  unitId: UNIT,
  opensAt: iso(START - 15 * MIN),
  closesAt: iso(CLOSES),
  extended: false,
  extendedAt: null,
  firstCodeShownAt: null,
  firstHostConfirmAt: null,
  state: 'open',
  openNotified: false,
  hostIds: ['h1'],
  updatedAt: iso(START - 86_400_000),
  updatedBy: 'system',
  ...over,
});
export const auditDocs = (store: FakeStore) =>
  store.paths(`orgs/${ORG}/audit/`).map((p) => store.at(p) as Record<string, unknown>);
export const eventDocs = (store: FakeStore) =>
  store.paths(`orgs/${ORG}/domainEvents/`).map((p) => store.at(p) as Record<string, unknown>);

/** A person with several roles in the unit (for example worker and host of one event). */
export const ctxRoles = (pid: string, roles: ('worker' | 'host' | 'unit_admin')[]): Ctx => ({
  orgId: ORG,
  pid,
  oa: false,
  units: { [UNIT]: roles },
});

export const orgAdminCtx = (pid = 'oa1'): Ctx => ({ orgId: ORG, pid, oa: true, units: {} });

/** An active membership as Identity writes it. */
export function seedMembership(store: FakeStore, pid: string, roles: string[], active = true) {
  store.seedMember(`${UNIT_PATH}/memberships/${pid}`, { roles, active });
}

/** Check-in ran: a code was shown 5 minutes before the start (P-57), nobody's record is touched. */
export function markRan(w: World, over: Record<string, unknown> = {}): void {
  w.store.seed(windowPath, windowDoc({ firstCodeShownAt: iso(START - 5 * MIN), ...over }));
}

/** The organization side the Hours engine reads (zone, hour limits), plus one worker's ledger. */
export function seedHours(store: FakeStore, w: string, n: number): void {
  store.seedMember(`${UNIT_PATH}/memberships/${w}`, {
    roles: ['worker'],
    workerAccess: OPEN_ACCESS,
    active: true,
    defaultGradingMinutesPerWeek: 600,
  });
  store.seed(ledgerOf(w), {
    allocatedByUnit: { [UNIT]: 600 },
    workMinutes: 60,
    entries: [{ slotPath: slotPath(n), unitId: UNIT, minutes: 60 }],
    version: 1,
  });
}

/** Hour limits and the unit's policy as Rules and Attendance read them. */
export function seedPolicies(store: FakeStore): void {
  store.seed(`orgs/${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  store.seed(`${UNIT_PATH}/policies/current`, {
    tiers: [{ maxHeadcount: null, slots: 1 }],
    weeklyClaimCap: 3,
    dailyShiftCap: 1,
    lockDays: 7,
    alertHours: [72, 48, 24],
    bufferMinutes: 15,
    roundToMinutes: 30,
    lateDropHours: 24,
    surveyGate: true,
    checkInWindow: 15,
  });
}
