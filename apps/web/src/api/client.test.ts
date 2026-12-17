import { expect, it, vi } from 'vitest';
import { BUSY_AUTO_RETRIES, BUSY_MIN_WAIT_MS, createClient } from './client';
import { ApiError } from './errors';
import { CLAIM_LIMIT, createLimiter } from './limiter';
import type { Transport } from './transport';

const ok = { slotPath: 's', state: 'assigned', existing: false };

function setup(script: (n: number) => unknown, start = 0) {
  let time = start;
  const calls: unknown[] = [];
  const sleeps: number[] = [];
  const transport: Transport = {
    call: (_name, input) => {
      calls.push(input);
      const r = script(calls.length);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
  };
  const client = createClient({
    transport,
    now: () => time,
    sleep: (ms) => {
      sleeps.push(ms);
      time += ms;
      return Promise.resolve();
    },
    random: () => 0,
  });
  return { client, calls, sleeps };
}

it('retries BUSY_RETRY at most twice, waiting at least a second each time', async () => {
  const busy = new ApiError('BUSY_RETRY', { retryAfterMs: 400 });
  const { client, calls, sleeps } = setup(() => busy);
  await expect(client.claim('e')).rejects.toMatchObject({ code: 'BUSY_RETRY' });
  expect(calls).toHaveLength(1 + BUSY_AUTO_RETRIES);
  expect(sleeps).toEqual([BUSY_MIN_WAIT_MS, BUSY_MIN_WAIT_MS]);
});

it('waits for the longer of the server hint and the minimum', async () => {
  const busy = new ApiError('BUSY_RETRY', { retryAfterMs: 3000 });
  const { client, sleeps } = setup((n) => (n === 1 ? busy : ok));
  await expect(client.claim('e')).resolves.toMatchObject({ state: 'assigned' });
  expect(sleeps).toEqual([3000]);
});

it('tells the screen about each automatic retry', async () => {
  const onRetry = vi.fn();
  const { client } = setup((n) => (n < 3 ? new ApiError('BUSY_RETRY') : ok));
  await client.claim('e', undefined, onRetry);
  expect(onRetry).toHaveBeenCalledTimes(2);
});

it.each(['SLOT_TAKEN', 'NOT_ELIGIBLE', 'RATE_LIMITED', 'NEEDS_HOUR_REASON'] as const)(
  'never retries %s on its own',
  async (code) => {
    const { client, calls } = setup(() => new ApiError(code));
    await expect(client.claim('e')).rejects.toMatchObject({ code });
    expect(calls).toHaveLength(1);
  },
);

it('sends the over-20 confirmation with the retry too', async () => {
  const confirm = {
    reasonCode: 'other',
    otherCampusJob: 'no',
    confirmedMaxGradingMinutes: 600,
    confirmationTextVersion: 'worker-v1',
  } as const;
  const { client, calls } = setup((n) => (n === 1 ? new ApiError('BUSY_RETRY') : ok));
  await client.claim('e', { overCap: confirm });
  expect(calls).toEqual([
    { eventPath: 'e', overCap: confirm },
    { eventPath: 'e', overCap: confirm },
  ]);
});

it('never goes over 10 attempts in 10 seconds, so it cannot beat the server limit', async () => {
  const { client, calls } = setup(() => ok);
  for (let i = 0; i < CLAIM_LIMIT.attempts; i += 1) await client.claim('e');
  await expect(client.claim('e')).rejects.toMatchObject({
    code: 'RATE_LIMITED',
    details: { retryAfterMs: CLAIM_LIMIT.windowMs },
  });
  expect(calls).toHaveLength(CLAIM_LIMIT.attempts);
});

it('turns transport failures into typed errors', async () => {
  const { client } = setup(() => new TypeError('offline'));
  await expect(client.listOpen()).rejects.toMatchObject({ code: 'NETWORK' });
});

it('frees an attempt exactly when its window has passed', () => {
  let t = 0;
  const limiter = createLimiter(() => t, 2, 1000);
  expect(limiter.take()).toBe(0);
  t = 400;
  expect(limiter.take()).toBe(0);
  t = 999;
  expect(limiter.take()).toBe(1);
  t = 1000;
  expect(limiter.take()).toBe(0);
});
