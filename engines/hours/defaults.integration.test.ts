import { expect, it } from 'vitest';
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
  slotOf,
  type World,
} from './testing.fakes';

const view = (w: World, week = WEEK) => w.run((tx) => ledgerView(tx, PERSON, week));
const setDefault = (w: World, minutes?: number) =>
  w.store.seed(`${UNIT_PATH}/memberships/pw1`, {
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
  w.store.seed('orgs/orgA/units/u2/memberships/pw1', { roles: ['worker'], active: false });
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
  expect(await view(w)).toEqual({ allocatedMinutes: 900, workMinutes: 400 });
});
