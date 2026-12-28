import { expect, it } from 'vitest';
import { readOwnWalkIns } from './own-reads';
import { expireSubstitutions } from './walk-in-expire';
import { MIN, UNIT_PATH, codeOf, ctxOf, slotPath } from './testing.fakes';
import { SUB, decide, request, world } from './testing.walkin.fakes';

const mine = (w: ReturnType<typeof world>, who = ctxOf('w3'), unit = UNIT_PATH) =>
  w.runtime.transact((s) => readOwnWalkIns(who, s.tx, unit));

it('[R-CHK-039] a declined walk-in sees their own request as not approved, with no other person named', async () => {
  const w = world();
  await request(w);
  expect(await mine(w)).toEqual([]);
  await decide(w, 'decline', false);
  const rows = await mine(w);
  expect(rows).toEqual([
    { eventPath: `${UNIT_PATH}/events/e1`, slotPath: slotPath(1), status: 'declined' },
  ]);
  expect(JSON.stringify(rows)).not.toMatch(/w1|w2|h1/);
});

it('[R-CHK-039] an expired request is listed too; an approved one and other people are not', async () => {
  const w = world();
  await request(w);
  w.clock += 24 * 60 * MIN;
  const due = { dueSubstitutions: () => Promise.resolve({ paths: [SUB] }) };
  await expireSubstitutions(due, w.runtime, new Date(w.clock));
  expect((await mine(w))[0]).toMatchObject({ status: 'expired' });
  expect(await mine(w, ctxOf('w1'))).toEqual([]);
  const v = world();
  await request(v);
  await decide(v, 'approve', true);
  expect(await mine(v)).toEqual([]);
});

it('[R-CHK-039] a unit of another organization is refused', async () => {
  const w = world();
  expect(await codeOf(mine(w, ctxOf('w3'), 'orgs/o2/units/u1'))).toBe('INVALID_INPUT');
});
