import { expect, it } from 'vitest';
import { allocationFor, setAllocation } from './allocation';
import { addWork } from './work';
import {
  PERSON,
  PID,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  ledgerAt,
  makeWorld,
  otherUnitAdmin,
  slotOf,
  type World,
} from './testing.fakes';

const set = (w: World, minutes = 480, reason = 'planned_grading', ctx = admin, unit = UNIT_PATH) =>
  w.run((_tx, deps) => setAllocation(ctx, PERSON, unit, WEEK, minutes, reason, deps));
const auditDocs = (w: World) =>
  w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p) as Record<string, unknown>);

it('refuses a person who is not an active worker of the unit', async () => {
  const w = makeWorld();
  const ghost = w.run((_t, deps) =>
    setAllocation(admin, 'orgs/orgA/people/nobody', UNIT_PATH, WEEK, 5, 'correction', deps),
  );
  expect(await codeOf(ghost)).toBe('NOT_A_MEMBER');
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: ['worker'], active: false });
  expect(await codeOf(set(w))).toBe('NOT_A_MEMBER');
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: ['host'], active: true });
  expect(await codeOf(set(w))).toBe('NOT_A_MEMBER');
});

it('[R-HRS-045] fails closed on malformed paths, week keys and callers', async () => {
  const w = makeWorld();
  const call = (person: string, unit: string, week: string, ctx = admin) =>
    codeOf(w.run((_t, deps) => setAllocation(ctx, person, unit, week, 5, 'correction', deps)));
  expect(await call('bad', UNIT_PATH, WEEK)).toBe('INVALID_INPUT');
  expect(await call(PERSON, 'bad', WEEK)).toBe('INVALID_INPUT');
  expect(await call(PERSON, UNIT_PATH, '2027-W54')).toBe('INVALID_INPUT');
  expect(await call(PERSON, UNIT_PATH, 'W10')).toBe('INVALID_INPUT');
  expect(await call(PERSON, UNIT_PATH, WEEK, null as never)).toBe('INVALID_INPUT');
  expect(await call(PERSON, UNIT_PATH, WEEK, { orgId: 'orgA', pid: 'x' } as never)).toBe(
    'INVALID_INPUT',
  );
  expect(await call(PERSON, UNIT_PATH, WEEK, { ...admin, pid: '../x' })).toBe('INVALID_INPUT');
});

it('[R-HRS-045] fails closed when the membership record has no valid default or shape', async () => {
  const w = makeWorld();
  const read = () => w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK));
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: ['worker'], active: true });
  expect(await codeOf(read())).toBe('MEMBERSHIP_INVALID');
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: -3,
  });
  expect(await codeOf(read())).toBe('MEMBERSHIP_INVALID');
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: 'worker', active: true });
  expect(await codeOf(read())).toBe('MEMBERSHIP_INVALID');
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { junk: true });
  expect(await codeOf(read())).toBe('MEMBERSHIP_INVALID');
  w.store.docs.delete(`${UNIT_PATH}/memberships/pw1`);
  expect(await codeOf(read())).toBe('NOT_A_MEMBER');
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, { roles: ['host'], active: true });
  expect(await read()).toBe(0);
  expect(await codeOf(w.run((tx) => allocationFor(tx, PERSON, 'bad/unit', WEEK)))).toBe(
    'INVALID_INPUT',
  );
});

it('keeps the work entries and the other units when it changes one allocation', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 120, deps));
  await set(w, 480);
  await w.run((_t, deps) =>
    setAllocation(
      { ...otherUnitAdmin },
      PERSON,
      'orgs/orgA/units/u2',
      WEEK,
      200,
      'correction',
      deps,
    ),
  );
  await set(w, 300, 'workload_change');
  expect(w.store.at(ledgerAt())).toMatchObject({
    allocatedByUnit: { u1: 300, u2: 200 },
    workMinutes: 120,
    entries: [{ slotPath: slotOf(1), unitId: 'u1', minutes: 120 }],
    version: 4,
  });
});

it('[R-HRS-043] records before and after values, the reason code and one event', async () => {
  const w = makeWorld();
  await set(w, 480);
  await set(w, 300, 'workload_change');
  const entries = auditDocs(w).sort((a, b) => String(a['id']).localeCompare(String(b['id'])));
  expect(entries).toHaveLength(2);
  const second = entries.find(
    (e) => (e['after'] as { allocatedMinutes: number }).allocatedMinutes === 300,
  );
  expect(second).toMatchObject({
    actorId: 'pa1',
    action: 'ledger.setAllocation',
    target: ledgerAt(),
    categories: ['hours'],
    before: { allocatedMinutes: 480 },
    after: { unitId: 'u1', weekKey: WEEK, allocatedMinutes: 300 },
    reason: 'workload_change',
    subjectIds: [PID],
  });
  const first = entries.find(
    (e) => (e['after'] as { allocatedMinutes: number }).allocatedMinutes === 480,
  );
  expect(first).toMatchObject({ before: { allocatedMinutes: 600 } }); // the default (L6)
  const events = w.store.paths('orgs/orgA/domainEvents/').map((p) => w.store.at(p));
  expect(events).toHaveLength(2);
  expect(events).toContainEqual(
    expect.objectContaining({
      type: 'ledger.allocationChanged',
      payload: {
        personId: PID,
        unitId: 'u1',
        weekKey: WEEK,
        allocatedMinutes: 300,
        previousMinutes: 480,
        reason: 'workload_change',
      },
    }),
  );
});

it('writes nothing when the audit write fails (the transaction is all or nothing)', async () => {
  const w = makeWorld();
  const call = w.run((_t, deps) =>
    setAllocation(admin, PERSON, UNIT_PATH, WEEK, 480, 'correction', {
      ...deps,
      newId: () => 'bad/id',
    }),
  );
  expect(await codeOf(call)).toBe('INVALID_INPUT');
  expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
});

it('fails closed on a membership that is not an object and on prototype-like IDs', async () => {
  const w = makeWorld();
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, 'junk' as never);
  expect(await codeOf(w.run((tx) => allocationFor(tx, PERSON, 'u1', WEEK)))).toBe(
    'MEMBERSHIP_INVALID',
  );
  expect(await codeOf(w.run((tx) => allocationFor(tx, PERSON, '__proto__', WEEK)))).toBe(
    'INVALID_INPUT',
  );
  const person = w.run((tx) => allocationFor(tx, 'orgs/__proto__/people/pw1', 'u1', WEEK));
  expect(await codeOf(person)).toBe('INVALID_INPUT');
  const unit = w.run((_t, deps) =>
    setAllocation(admin, PERSON, 'orgs/orgA/units/__proto__', WEEK, 5, 'correction', deps),
  );
  expect(await codeOf(unit)).toBe('INVALID_INPUT');
  const slot = w.run((tx, deps) =>
    addWork(tx, PERSON, 'orgs/__proto__/units/u1/events/e1/slots/s1', 'u1', START, 5, deps),
  );
  expect(await codeOf(slot)).toBe('INVALID_INPUT');
  const slotUnit = w.run((tx, deps) =>
    addWork(tx, PERSON, 'orgs/orgA/units/__proto__/events/e1/slots/s1', 'u1', START, 5, deps),
  );
  expect(await codeOf(slotUnit)).toBe('INVALID_INPUT');
});

it('[R-HRS-043] the before value of a unit that joined after the week opened is its default', async () => {
  const w = makeWorld();
  w.store.seed(ledgerAt(), {
    allocatedByUnit: { u1: 600 }, // u2 joined later: nothing stored for it
    workMinutes: 0,
    entries: [],
    version: 1,
  });
  const res = await w.run((_t, deps) =>
    setAllocation(otherUnitAdmin, PERSON, 'orgs/orgA/units/u2', WEEK, 100, 'workload_change', deps),
  );
  expect(res.previousMinutes).toBe(300);
  const entry = auditDocs(w).find((e) => e['action'] === 'ledger.setAllocation');
  expect(entry).toMatchObject({
    before: { allocatedMinutes: 300 },
    after: { allocatedMinutes: 100 },
  });
});
