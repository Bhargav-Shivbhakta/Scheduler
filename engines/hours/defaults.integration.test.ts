import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { lowerAllocationForApproval } from './approval';
import { ledgerView } from './view';
import { addWork, removeWork } from './work';
import {
  DAY,
  PERSON,
  START,
  UNIT_PATH,
  WEEK,
  admin,
  codeOf,
  makeWorld,
  otherUnitAdmin,
  slotOf,
  type World,
} from './testing.fakes';

const view = (w: World, week = WEEK) => w.run((tx) => ledgerView(tx, PERSON, week));
const setDefault = (w: World, minutes?: number) =>
  w.store.seedMember(`${UNIT_PATH}/memberships/pw1`, {
    roles: ['worker'],
    active: true,
    ...(minutes === undefined ? {} : { defaultGradingMinutesPerWeek: minutes }),
  });

it('[R-HRS-046] hour limits count every unit default, a stored value, and fail closed without a default', async () => {
  const w = makeWorld();
  expect(await view(w)).toEqual({ allocatedMinutes: 900, workMinutes: 0 }); // 600 + 300
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 200, deps));
  expect(await view(w)).toEqual({ allocatedMinutes: 900, workMinutes: 200 });
  setDefault(w, 50);
  expect(await view(w, '2027-W11')).toEqual({ allocatedMinutes: 350, workMinutes: 0 });
  setDefault(w);
  expect(await codeOf(view(w, '2027-W11'))).toBe('MEMBERSHIP_INVALID');
  setDefault(w, 600);
  w.store.seedMember('orgs/orgA/units/u2/memberships/pw1', { roles: ['worker'], active: false });
  expect(await view(w, '2027-W11')).toEqual({ allocatedMinutes: 600, workMinutes: 0 });
});

it('[R-HRS-047] a default changed after the week was written does not change that week', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 200, deps));
  setDefault(w, 100);
  expect(await view(w)).toEqual({ allocatedMinutes: 900, workMinutes: 200 }); // snapshot kept
  expect(await view(w, '2027-W11')).toEqual({ allocatedMinutes: 400, workMinutes: 0 });
});

it('[R-HRS-049] claim, approval and drop: the allocation goes back to its prior value', async () => {
  const w = makeWorld();
  await w.run((tx, deps) => addWork(tx, PERSON, slotOf(1), 'u1', START, 400, deps));
  const input = {
    slotPath: slotOf(9),
    startsAt: START,
    minutes: 120,
    requestExpiresAt: START - DAY,
  };
  const res = await w.run((tx, deps) =>
    lowerAllocationForApproval(tx, admin, PERSON, UNIT_PATH, input, deps),
  );
  expect(res).toMatchObject({ ok: true, allocatedMinutes: 380 });
  expect(await view(w)).toEqual({ allocatedMinutes: 680, workMinutes: 520 });
  await w.run((tx, deps) => removeWork(tx, PERSON, slotOf(9), START, deps));
  // 600 prior, but u2's 300 and the 400 of work that remains leave room for 500 only
  expect(await view(w)).toEqual({ allocatedMinutes: 800, workMinutes: 400 });
});

it('[R-HRS-050] an approval cannot take hours from another unit: all grading in u2 means ALLOCATION_TOO_LOW', async () => {
  const w = makeWorld();
  const set = (ctx: typeof admin, unit: string, minutes: number) =>
    w.run((_t, deps) => setAllocation(ctx, PERSON, unit, WEEK, minutes, 'planned_grading', deps));
  await set(admin, UNIT_PATH, 0);
  await set(otherUnitAdmin, 'orgs/orgA/units/u2', 1200);
  const before = await view(w);
  expect(before).toEqual({ allocatedMinutes: 1200, workMinutes: 0 });
  const input = {
    slotPath: slotOf(9),
    startsAt: START,
    minutes: 60,
    requestExpiresAt: START - DAY,
  };
  const res = await w.run((tx, deps) =>
    lowerAllocationForApproval(tx, admin, PERSON, UNIT_PATH, input, deps),
  );
  expect(res).toEqual({ ok: false, reason: 'ALLOCATION_TOO_LOW' });
  expect(await view(w)).toEqual(before); // nothing changed, u2's allocation untouched
});
