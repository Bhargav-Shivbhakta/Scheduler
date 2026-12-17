import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  emptyBooking,
  errorOf,
  iso,
  makeWorld,
  NOW,
  slotPath,
  START,
  UNIT_PATH,
} from './testing.fakes';

const w1 = ctxOf('w1');

describe('claimSlot (1/5)', () => {
  it('[R-CLM-020] assigns the slot, bumps its version and records claimedAt', async () => {
    const w = makeWorld();
    const r = await claimSlot(w1, slotPath(1), w.runtime);
    expect(r).toMatchObject({ state: 'assigned', version: 2, minutes: 90, existing: false });
    expect(w.store.at(slotPath(1))).toMatchObject({
      state: 'assigned',
      version: 2,
      held: false,
    });
    expect(w.store.at(assignmentOf(1))).toEqual({
      assigneeId: 'w1',
      hostIds: ['h1'],
      claimedAt: iso(NOW),
    });
    const booking = w.store.at<{
      assignments: { slotPath: string; minutes: number; startsAt: number }[];
      version: number;
    }>(bookingOf('w1'));
    expect(booking?.assignments).toMatchObject([
      { slotPath: slotPath(1), minutes: 90, startsAt: START },
    ]);
    expect(booking?.version).toBe(2);
  });

  it('[R-CLM-019] claiming a slot you already hold returns it and writes nothing', async () => {
    const w = makeWorld();
    await claimSlot(w1, slotPath(1), w.runtime);
    const before = w.store.commits.length;
    const again = await claimSlot(w1, slotPath(1), w.runtime);
    expect(again).toMatchObject({ state: 'assigned', version: 2, existing: true });
    expect(w.store.commits.length).toBe(before);
  });
});

describe('claimSlot (2/5) (1/2)', () => {
  it('[R-CLM-013] the first eligible worker wins and no score is read', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    w.store.seed(bookingOf('w2'), emptyBooking({ score: 99 }));
    await claimSlot(w1, slotPath(1), w.runtime);
    expect(await codeOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).toBe('SLOT_TAKEN');
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
  });

  it('[R-STF-007] refuses a host of the event', async () => {
    const w = makeWorld(['w1']);
    w.store.seedMember(`${UNIT_PATH}/memberships/h1`, {
      roles: ['host', 'worker'],
      active: true,
      defaultGradingMinutesPerWeek: 0,
    });
    w.store.seed(bookingOf('h1'), emptyBooking());
    const e = await errorOf(claimSlot(ctxOf('h1'), slotPath(1), w.runtime));
    expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'IS_HOST' });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  });
});

describe('claimSlot (2/5) (2/2)', () => {
  it('refuses a worker whose membership is not active, mapped through the Rules table', async () => {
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
      active: false,
      defaultGradingMinutesPerWeek: 600,
    });
    expect(await errorOf(claimSlot(w1, slotPath(1), w.runtime))).toMatchObject({
      code: 'NOT_ELIGIBLE',
      reason: 'NOT_MEMBER',
    });
  });
});

describe('claimSlot (3/5) (1/2)', () => {
  it('[R-CLM-033] refuses another organization, another unit and a caller without the role', async () => {
    const w = makeWorld();
    expect(await codeOf(claimSlot(ctxOf('w1', 'worker', 'o2'), slotPath(1), w.runtime))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(await codeOf(claimSlot(ctxOf('w1', 'host'), slotPath(1), w.runtime))).toBe(
      'NOT_AUTHORIZED',
    );
    expect(
      await codeOf(
        claimSlot(
          { orgId: 'o1', pid: 'w1', oa: false, units: { u2: ['worker'] } },
          slotPath(1),
          w.runtime,
        ),
      ),
    ).toBe('NOT_AUTHORIZED');
  });

  it('fails closed on malformed context and paths', async () => {
    const w = makeWorld();
    await expect(claimSlot(undefined, slotPath(1), w.runtime)).rejects.toThrow(/caller context/);
    await expect(claimSlot({ orgId: 'o1', pid: 'w1' }, slotPath(1), w.runtime)).rejects.toThrow(
      /caller context/,
    );
    await expect(claimSlot(w1, 'orgs/o1/units/u1/events/e1', w.runtime)).rejects.toThrow(
      /slot path/,
    );
    await expect(claimSlot(w1, 'orgs/o1/units/u1/events/e1/slots/../x', w.runtime)).rejects.toThrow(
      /slot path/,
    );
  });
});

describe('claimSlot (3/5) (2/2)', () => {
  it('[R-CLM-032] refuses a claim when the booking record is missing (Import creates it)', async () => {
    const w = makeWorld(['w1']);
    w.store.docs.delete(bookingOf('w1'));
    expect(await codeOf(claimSlot(w1, slotPath(1), w.runtime))).toBe('BOOKING_RECORD_MISSING');
  });
});
