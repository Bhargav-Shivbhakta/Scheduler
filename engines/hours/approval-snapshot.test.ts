import { expect, it } from 'vitest';
import { lowerAllocationForApproval } from './approval';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  ledgerAt,
  makeWorld,
  slotOf,
  type World,
} from './testing.fakes';

const approve = (w: World) =>
  w.run((tx, deps) =>
    lowerAllocationForApproval(
      tx,
      admin,
      PERSON,
      UNIT_PATH,
      { slotPath: slotOf(9), startsAt: START, minutes: 120, requestExpiresAt: START - DAY },
      deps,
    ),
  );

it('[R-HRS-047] an approval that opens the week snapshots it and audits the snapshot', async () => {
  const w = makeWorld();
  expect(await approve(w)).toMatchObject({ ok: true, reducedByMinutes: 0 });
  expect(w.store.at(ledgerAt())).toMatchObject({ allocatedByUnit: { u1: 600, u2: 300 } });
  const entry = w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p));
  expect(entry).toEqual([
    expect.objectContaining({
      action: 'ledger.weekOpened',
      actorId: 'pa1',
      after: {
        weekKey: WEEK,
        snapshot: [
          { unitId: 'u1', allocatedMinutes: 600 },
          { unitId: 'u2', allocatedMinutes: 300 },
        ],
      },
    }),
  ]);
});

it('[R-HRS-047] [R-HRS-049] a lowering that opens the week records the snapshot and the slot', async () => {
  const w = makeWorld();
  w.store.seedMember('orgs/orgA/units/u1/memberships/pw1', {
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: 1000,
  });
  expect(await approve(w)).toMatchObject({
    ok: true,
    allocatedMinutes: 780,
    reducedByMinutes: 220,
  });
  const [entry] = w.store.paths('orgs/orgA/audit/').map((p) => w.store.at(p) as { after: object });
  expect(entry?.after).toMatchObject({
    allocatedMinutes: 780,
    slotPath: slotOf(9),
    snapshot: [
      { unitId: 'u1', allocatedMinutes: 1000 },
      { unitId: 'u2', allocatedMinutes: 300 },
    ],
  });
});
