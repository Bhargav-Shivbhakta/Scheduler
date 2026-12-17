import { describe, expect, it } from 'vitest';
import { withRetry } from './retry';
import type { BookingRuntime, TxScope } from './ports';
import { ContentionError } from './testing.fakes';

function runtime(
  failures: unknown[],
  random = 0,
): BookingRuntime & { sleeps: number[]; calls: number } {
  const r = {
    sleeps: [] as number[],
    calls: 0,
    transact: <T>(fn: (s: TxScope) => Promise<T>) => {
      r.calls += 1;
      const failure = failures.shift();
      return failure === undefined ? fn({} as TxScope) : Promise.reject(failure as Error);
    },
    snapshot: <T>(fn: (r: never) => Promise<T>) => fn({} as never),
    isContention: (e: unknown) => e instanceof ContentionError,
    sleep: (ms: number) => Promise.resolve(void r.sleeps.push(ms)),
    random: () => random,
  };
  return r;
}

describe('withRetry (1/2)', () => {
  it('[R-CLM-018] retries a contended transaction with growing, jittered waits', async () => {
    const r = runtime([new ContentionError(), new ContentionError()], 0.5);
    expect(await withRetry(r, () => Promise.resolve('done'))).toBe('done');
    expect(r.calls).toBe(3);
    expect(r.sleeps).toEqual([15, 30]);
  });

  it('[R-CLM-018] returns BUSY_RETRY after the fifth retry, not before', async () => {
    const five = runtime(Array.from({ length: 5 }, () => new ContentionError()));
    expect(await withRetry(five, () => Promise.resolve(1))).toBe(1);
    const six = runtime(Array.from({ length: 6 }, () => new ContentionError()));
    await expect(withRetry(six, () => Promise.resolve(1))).rejects.toMatchObject({
      code: 'BUSY_RETRY',
    });
    expect(six.calls).toBe(6);
    expect(six.sleeps).toHaveLength(5);
  });

  it('[R-CLM-018] caps the wait and keeps the jitter inside half to full of the base', async () => {
    const lo = runtime(
      Array.from({ length: 5 }, () => new ContentionError()),
      0,
    );
    await withRetry(lo, () => Promise.resolve(1));
    expect(lo.sleeps).toEqual([10, 20, 40, 80, 160]);
    const hi = runtime(
      Array.from({ length: 5 }, () => new ContentionError()),
      0.999,
    );
    await withRetry(hi, () => Promise.resolve(1));
    expect(hi.sleeps.every((s, i) => s <= 20 * 2 ** i && s >= 10 * 2 ** i)).toBe(true);
  });

  it('passes any other error straight through without retrying', async () => {
    const r = runtime([new Error('boom')]);
    await expect(withRetry(r, () => Promise.resolve(1))).rejects.toThrow('boom');
    expect(r.calls).toBe(1);
  });
});

describe('withRetry (2/2)', () => {
  it('refuses a jitter outside [0, 1)', async () => {
    for (const bad of [1, -0.1, Number.NaN]) {
      const r = runtime([new ContentionError()], bad);
      await expect(withRetry(r, () => Promise.resolve(1))).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    }
  });
});
