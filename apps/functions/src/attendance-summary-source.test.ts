import type { Ctx } from '@scheduler/engine-identity';
import { expect, it } from 'vitest';
import { createShiftSource } from './attendance-summary-source';
import {
  ORG,
  END,
  EVENT,
  RANGE,
  UNIT,
  admin,
  checkin,
  iso,
  lister,
  slot,
  world,
} from './attendance-summary-test.fakes';

it('[R-RPT-016] reads every assigned slot with its check-in, as roles and statuses only', async () => {
  const { scope } = world();
  const page = await createShiftSource(lister).unitShifts(admin, UNIT, RANGE, scope, 100);
  const by = Object.fromEntries(page.facts.map((f) => [f.personId, f]));
  expect(Object.keys(by)).toEqual(['w1', 'w2', 'w3']);
  expect(by['w1']).toMatchObject({
    course: 'CS 160',
    title: 'Midterm 2',
    status: 'present',
    method: 'code',
    confirmedByRole: null,
    creditMinutes: 150,
    changeableUntil: null,
  });
  expect(by['w2']).toMatchObject({ status: 'missing', method: null, checkedInAt: null });
  expect(by['w2']?.changeableUntil).toBe(END + 21 * 86_400_000);
  expect(by['w3']).toMatchObject({
    status: 'present',
    method: 'host',
    confirmedByRole: 'host',
    changedAt: END + 3_600_000,
  });
  expect(JSON.stringify(page)).not.toMatch(/h1|confirmedBy"|no_check_in|no_show/);
});

it('[R-RPT-004] the audited reads of Booking and Attendance log a disclosure each, in the same transaction', async () => {
  const { scope, audit } = world();
  await createShiftSource(lister).unitShifts(admin, UNIT, RANGE, scope, 100);
  expect(audit.map((a) => (a as { purpose: string }).purpose)).toEqual(['review', 'review']);
});

it('[R-RPT-015] classifies contested, decided and pending records (a pending row can change until the contest window ends, L13-3)', async () => {
  const w = world();
  w.docs.set(
    `${UNIT}/checkins/e1_w2`,
    checkin('w2', {
      status: 'no_check_in',
      method: null,
      at: null,
      contest: { at: iso(END), reasonCode: 'was_present', decideBy: iso(END + 86_400_000) },
    }),
  );
  w.docs.set(
    `${UNIT}/checkins/e1_w1`,
    checkin('w1', {
      method: 'correction',
      correction: {
        at: iso(END + 5),
        outcome: 'present',
        reasonCode: 'record_error',
        decidedBy: 'a2',
      },
    }),
  );
  w.docs.delete(`${UNIT}/checkins/e1_w3`);
  const facts = (await createShiftSource(lister).unitShifts(admin, UNIT, RANGE, w.scope, 100))
    .facts;
  const by = Object.fromEntries(facts.map((f) => [f.personId, f]));
  expect(by['w2']).toMatchObject({ status: 'contested', changeableUntil: END + 86_400_000 });
  expect(by['w1']).toMatchObject({
    status: 'corrected',
    method: 'admin_correction',
    confirmedByRole: 'admin',
    changedAt: END + 5,
  });
  expect(by['w3']).toMatchObject({
    status: 'pending',
    changeableUntil: END + 21 * 86_400_000,
  });
});

it('reads nothing for a cancelled event', async () => {
  const w = world();
  w.docs.set(EVENT, { offeringId: 'off1', kind: 'Midterm 2', status: 'cancelled' });
  expect(
    (await createShiftSource(lister).unitShifts(admin, UNIT, RANGE, w.scope, 100)).facts,
  ).toEqual([]);
});

it('refuses a range with too many events and a stored record that is not valid', async () => {
  const { scope, docs } = world();
  const many = (_u: string, _r: unknown, after: string | undefined) =>
    Promise.resolve({
      ids: Array.from({ length: 100 }, (_, i) => `x${after ?? ''}${i}`),
      next: `${after ?? ''}n`,
    });
  expect((await createShiftSource(many).unitShifts(admin, UNIT, RANGE, scope, 100)).truncated).toBe(
    true,
  );
  docs.set(EVENT, { offeringId: 'off1' });
  await expect(
    createShiftSource(lister).unitShifts(admin, UNIT, RANGE, scope, 100),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
  docs.set(EVENT, { offeringId: 'off1', kind: 'M', status: 'locked' });
  docs.set(`${UNIT}/offerings/off1`, { termId: 't1' });
  await expect(
    createShiftSource(lister).unitShifts(admin, UNIT, RANGE, scope, 100),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
  docs.set(`${UNIT}/offerings/off1`, { subject: 'CS', catalog: '1' });
  docs.set(`${EVENT}/slots/s1`, { state: 'assigned' });
  await expect(
    createShiftSource(lister).unitShifts(admin, UNIT, RANGE, scope, 100),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
});

it('[R-RPT-011] a worker\u2019s own shifts come from their own booking and check-in records, with a way to ask for a correction', async () => {
  const w = world();
  w.docs.set(
    `${UNIT}/checkins/e1_w1`,
    checkin('w1', { status: 'no_check_in', method: null, at: null }),
  );
  const me: Ctx = { orgId: ORG, pid: 'w1', oa: false, units: { u1: ['worker'] } };
  const page = await createShiftSource(lister).ownShifts(me, UNIT, RANGE, w.scope, 100);
  expect(page.facts.map((f) => [f.personId, f.status, f.contestRef])).toEqual([
    ['w1', 'missing', `${UNIT}/checkins/e1_w1`],
  ]);
  expect(w.audit).toEqual([]);
  const outside = await createShiftSource(lister).ownShifts(
    me,
    UNIT,
    { fromMs: 0, toMs: 5 },
    w.scope,
    100,
  );
  expect(outside.facts).toEqual([]);
  const other = await createShiftSource(lister).ownShifts(
    me,
    'orgs/o1/units/u2',
    RANGE,
    w.scope,
    100,
  );
  expect(other.facts).toEqual([]);
});

it('an own shift whose event is cancelled, or whose slot is open again, is left out; a booking record that is not valid fails', async () => {
  const w = world();
  const me: Ctx = { orgId: ORG, pid: 'w1', oa: false, units: { u1: ['worker'] } };
  w.docs.set(`${EVENT}/slots/s1`, slot('cancelled'));
  expect((await createShiftSource(lister).ownShifts(me, UNIT, RANGE, w.scope, 100)).facts).toEqual(
    [],
  );
  w.docs.set(EVENT, { offeringId: 'off1', kind: 'M', status: 'cancelled' });
  expect((await createShiftSource(lister).ownShifts(me, UNIT, RANGE, w.scope, 100)).facts).toEqual(
    [],
  );
  w.docs.set(`orgs/${ORG}/people/w1/booking/t1`, { assignments: 'x' });
  await expect(
    createShiftSource(lister).ownShifts(me, UNIT, RANGE, w.scope, 100),
  ).rejects.toMatchObject({ code: 'RECORD_INVALID' });
});

it('[R-API-048] lateAt reaches the unit admin’s facts only for a check-in by the ISA’s own code after the start; host, correction and the worker’s own read give none', async () => {
  const w = world();
  w.docs.set(`${UNIT}/checkins/e1_w1`, checkin('w1', { late: true, at: iso(END - 3_000_000) }));
  w.docs.set(
    `${UNIT}/checkins/e1_w3`,
    checkin('w3', { late: true, method: 'host', confirmedBy: 'h1', hostConfirmedAt: iso(END) }),
  );
  const src = createShiftSource(lister);
  const by = Object.fromEntries(
    (await src.unitShifts(admin, UNIT, RANGE, w.scope, 100)).facts.map((f) => [f.personId, f]),
  );
  expect(by['w1']?.lateAt).toBe(END - 3_000_000);
  expect(by['w2']?.lateAt).toBeNull();
  expect(by['w3']?.lateAt).toBeNull();
  w.docs.set(
    `${UNIT}/checkins/e1_w1`,
    checkin('w1', { late: true, method: 'correction', at: iso(END - 3_000_000) }),
  );
  const fixed = await src.unitShifts(admin, UNIT, RANGE, w.scope, 100);
  expect(fixed.facts.find((f) => f.personId === 'w1')?.lateAt).toBeNull();
  const w1: Ctx = { orgId: ORG, pid: 'w1', oa: false, units: { u1: ['worker'] } };
  const own = await src.ownShifts(w1, UNIT, RANGE, w.scope, 100);
  expect(own.facts.every((f) => f.lateAt === null)).toBe(true);
});
