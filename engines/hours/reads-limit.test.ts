import { expect, it } from 'vitest';
import { readUnitHours } from './reads';
import { UNIT_PATH, WEEK, admin, codeOf, makeWorld } from './testing.fakes';

const unit = (w: ReturnType<typeof makeWorld>) =>
  w.run((_t, deps) => readUnitHours(admin, UNIT_PATH, WEEK, deps));

it('[R-HRS-045] reads a unit with exactly 500 memberships, and refuses 501 whatever their roles', async () => {
  const w = makeWorld(); // pw1 and pa1 are two of them
  const add = (i: number, roles: string[]) =>
    w.store.seedMember(`${UNIT_PATH}/memberships/x${i}`, {
      roles,
      active: true,
      defaultGradingMinutesPerWeek: 1,
    });
  for (let i = 0; i < 497; i++) add(i, ['worker']);
  add(497, ['host']);
  expect((await unit(w)).rows).toHaveLength(498); // 497 workers and pw1
  add(498, ['host']);
  expect(await codeOf(unit(w))).toBe('INVALID_INPUT'); // 501: hosts count, nothing is cut off
});
