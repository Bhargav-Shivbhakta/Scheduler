import { must } from './testing.must';
import type { ReportScope, UnitReportDeps } from './index';
import { COPY, ORG, OTHER_UNIT_PATH, UNIT_PATH, makeWorld, storeLister } from './testing.fakes';
import type { World } from './testing.fakes';

export const RANGE = { from: '2027-04-05T07:00:00.000Z', to: '2027-04-12T07:00:00.000Z' };
export const WEEK = '2027-W14';

const ev = (_id: string, startsAt: string, extra: object = {}) => ({
  offeringId: 'off1',
  unitId: 'u1',
  startsAt,
  requiredSlots: 2,
  creditMinutes: 150,
  status: 'scheduled',
  ...extra,
});

function seedEvents(w: World): void {
  const s = w.store;
  s.seed(`${UNIT_PATH}/events/e1`, ev('e1', '2027-04-06T17:00:00.000Z'));
  s.seed(`${UNIT_PATH}/events/e2`, ev('e2', '2027-04-08T17:00:00.000Z', { requiredSlots: 1 }));
  s.seed(`${UNIT_PATH}/events/e3`, ev('e3', '2027-04-09T17:00:00.000Z', { status: 'cancelled' }));
  s.seed(`${UNIT_PATH}/events/e1/slots/s1`, { state: 'assigned' });
  s.seed(`${UNIT_PATH}/events/e1/slots/s2`, { state: 'open' });
  s.seed(`${UNIT_PATH}/offerings/off1`, {
    termId: 't1',
    subject: 'CS',
    catalog: '160',
    section: '01',
  });
  s.seed(`${UNIT_PATH}/offerings/off2`, {
    termId: 't1',
    subject: 'CS',
    catalog: '210',
    section: '01',
  });
  s.seed(`${UNIT_PATH}/offerings/off3`, {
    termId: 't1',
    subject: 'CS',
    catalog: '300',
    section: '01',
    skip: true,
  });
  s.seed(`${UNIT_PATH}/offerings/off4`, {
    termId: 't2',
    subject: 'CS',
    catalog: '400',
    section: '01',
  });
}

function seedPeople(w: World): void {
  const s = w.store;
  const member = (min: number) => ({
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: min,
  });
  s.seedMember(`${UNIT_PATH}/memberships/w1`, member(600));
  s.seedMember(`${UNIT_PATH}/memberships/w2`, member(600));
  s.seedMember(`${OTHER_UNIT_PATH}/memberships/w1`, member(300));
  s.seedMember(`${UNIT_PATH}/memberships/a1`, { roles: ['unit_admin'], active: true });
  const ledger = (minutes: number) => ({
    allocatedByUnit: {},
    workMinutes: minutes,
    version: 1,
    entries: [{ slotPath: `${UNIT_PATH}/events/e1/slots/s1`, unitId: 'u1', minutes }],
  });
  const request = (personId: string, state: string, minutes: number, unit = 'u1') => ({
    personId,
    unitId: unit,
    eventId: 'e1',
    slotPath: `orgs/${ORG}/units/${unit}/events/e1/slots/s1`,
    weekKey: WEEK,
    requestedMinutes: minutes,
    reasonCode: 'other',
    workerConfirmed: true,
    state,
    expiresAt: '2027-04-06T17:00:00.000Z',
    version: 1,
  });
  s.seed(`${UNIT_PATH}/overcapRequests/r1`, request('w2', 'pending', 150));
  s.seed(`${UNIT_PATH}/overcapRequests/r2`, request('w1', 'approved', 150));
  s.seed(`${UNIT_PATH}/overcapRequests/r3`, request('w2', 'declined', 150));
  s.seed(`${OTHER_UNIT_PATH}/overcapRequests/r9`, request('w1', 'pending', 90, 'u2'));
  s.seed(`orgs/${ORG}/people/w1/ledgers/${WEEK}`, ledger(400));
  s.seed(`orgs/${ORG}/people/w2/ledgers/${WEEK}`, ledger(100));
}

export function setup() {
  const w = makeWorld();
  seedEvents(w);
  seedPeople(w);
  const deps: UnitReportDeps = { events: storeLister(w.store), notice: COPY.notice };
  const hours = {
    copy: COPY,
    fileId: 'f1',
    unitName: async (s: ReportScope, p: string) => must(await s.tx.get<{ name: string }>(p)).name,
  };
  return { w, deps, hours };
}
