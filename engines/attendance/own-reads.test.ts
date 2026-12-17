import { expect, it } from 'vitest';
import { hostConfirm } from './host-confirm';
import { readOwnCheckin } from './own-reads';
import { EVENT_PATH, codeOf, ctxOf, makeWorld } from './testing.fakes';

const own = (w: ReturnType<typeof makeWorld>, who: unknown, path = EVENT_PATH) =>
  w.runtime.transact((s) => readOwnCheckin(who, s.tx, path));

it('[R-CHK-018] a worker reads only their own check-in, with its path, and nobody else\u2019s', async () => {
  const w = makeWorld();
  await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps);
  const mine = await own(w, ctxOf('w1'));
  expect(mine.row).toMatchObject({ personId: 'w1', status: 'present', method: 'host' });
  expect(mine.path).toMatch(/\/checkins\/e1_w1$/);
  expect((await own(w, ctxOf('w2'))).row).toBeUndefined();
});

it('[R-CHK-018] refuses an event in another organization and a bad path or caller', async () => {
  const w = makeWorld();
  const foreign = EVENT_PATH.replace('orgs/o1/', 'orgs/o2/');
  expect(await codeOf(own(w, ctxOf('w1'), foreign))).toBe('INVALID_INPUT');
  expect(await codeOf(own(w, ctxOf('w1'), 'nope'))).toBe('INVALID_INPUT');
  expect(await codeOf(own(w, {}))).toBe('INVALID_INPUT');
});
