import { expect, it } from 'vitest';
import type { MockServer } from './server';
import { make } from './test-kit';
import type { Output } from '../types';

const hours = async (server: MockServer, input: object) =>
  (await server.call('hours.mine', input as never)) as Output<'hours.mine'>;

it('[R-UX-059] offers the four weeks, answers each, and refuses a fifth', async () => {
  const server = make();
  const first = await hours(server, {});
  expect(first.weeks).toHaveLength(4);
  expect(first.weekKey).toBe(first.current);
  for (const w of first.weeks) {
    const out = await hours(server, { weekKey: w.weekKey });
    expect(out.weekKey).toBe(w.weekKey);
    expect(out.weeks).toHaveLength(4);
  }
  await expect(server.call('hours.mine', { weekKey: 'nope' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});

it('[R-UX-059] a week other than this one shows no allocation or units', async () => {
  const server = make();
  const first = await hours(server, {});
  const other = first.weeks.find((w) => w.weekKey !== first.current);
  const out = await hours(server, { weekKey: other?.weekKey });
  expect(out).toMatchObject({ allocatedMinutes: 0, proctoringMinutes: 0, units: [] });
});
