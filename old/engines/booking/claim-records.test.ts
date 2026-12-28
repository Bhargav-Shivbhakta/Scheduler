import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  DAY,
  emptyBooking,
  iso,
  ledgerOf,
  makeWorld,
  slotDoc,
  slotPath,
  END,
  UNIT_PATH,
} from './testing.fakes';

const w1 = ctxOf('w1');

describe('claimSlot (4/5)', () => {
  it('refuses malformed stored records instead of guessing', async () => {
    const w = makeWorld();
    w.store.seed(slotPath(1), slotDoc({ state: 'bogus' }));
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    w.store.seed(slotPath(1), slotDoc({ unitId: 'u9' }));
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    w.store.seed(slotPath(1), slotDoc());
    w.store.seed(assignmentOf(1), { assigneeId: 5 });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    w.store.docs.delete(assignmentOf(1));
    w.store.seed(bookingOf('w1'), emptyBooking({ pendingSurveyCount: -1 }));
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
  });

  it('refuses when the event, offering or organization records are missing or invalid', async () => {
    const mk = () => makeWorld();
    let w = mk();
    w.store.docs.delete(`orgs/o1/units/u1/events/e1`);
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('INVALID_INPUT');
    w = mk();
    w.store.seed('orgs/o1/units/u1/events/e1', { status: 'locked' });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    w = mk();
    w.store.docs.delete(`${UNIT_PATH}/offerings/off1`);
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('INVALID_INPUT');
    w = mk();
    w.store.seed(`${UNIT_PATH}/offerings/off1`, { termId: 7 });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
    w = mk();
    w.store.seed('orgs/o1/public/profile', { name: 'x' });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('INVALID_INPUT');
    w = mk();
    w.store.seed('orgs/o1/flags/current', { surveysEnabled: 'yes' });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('RECORD_INVALID');
  });
});

describe('claimSlot (5/5) (1/2)', () => {
  it('refuses an invalid clock and a slot whose copy differs from its event', async () => {
    const w = makeWorld();
    w.runtime.transact = (fn) =>
      fn({
        tx: undefined as never,
        auditTx: undefined as never,
        now: () => new Date('x'),
        newId: () => 'a',
      });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).not.toBe('OK');
    const v = makeWorld();
    v.store.seed(slotPath(1), slotDoc({ endsAt: iso(END + 60_000) }));
    expect(await codeOf(claimSlot(w1, slotPath(1), v.runtime))).toBe('INVALID_INPUT');
  });

  it('[R-HRS-055] refuses an over-limit claim with HOUR_CAP_SOFT while requests are off, assigning nothing', async () => {
    const w = makeWorld();
    w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
      roles: ['worker'],
      workerAccess: {
        startsAt: '2020-01-01T00:00:00.000Z',
        endsAt: '2099-01-01T00:00:00.000Z',
        kind: 'term',
        termIds: [],
        setBy: 'import',
        noticeSentFor: null,
      },
      active: true,
      defaultGradingMinutesPerWeek: 1150,
    });
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('HOUR_CAP_SOFT');
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', version: 1 });
    expect(w.store.at(ledgerOf('w1'))).toBeUndefined();
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ assignments: [] });
  });
});

describe('claimSlot (5/5) (2/2)', () => {
  it('does not touch the event document', async () => {
    const w = makeWorld();
    const before = JSON.stringify(w.store.at('orgs/o1/units/u1/events/e1'));
    await claimSlot(w1, slotPath(1), w.runtime);
    expect(JSON.stringify(w.store.at('orgs/o1/units/u1/events/e1'))).toBe(before);
    expect(DAY).toBeGreaterThan(0);
  });
});
