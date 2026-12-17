import type { BookingRuntime } from '@scheduler/engine-booking';
import { describe, expect, it } from 'vitest';
import { sweepStuckChanges } from './booking-sweeper';
import type { ChangingRow, SweepSource } from './booking-sweeper';

const NOW = new Date('2027-03-01T12:00:00.000Z');
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const row = (n: number, min: number): ChangingRow => ({
  path: `orgs/o1/units/u1/events/e${n}`,
  status: 'changing',
  changingSince: ago(min),
  version: 4,
});

const EMPTY_READER = {
  get: () => Promise.resolve(undefined),
  listAll: () => Promise.resolve([]),
  now: () => new Date(0),
};

/** A runtime whose first read is recorded; the transaction then stops. */
function runtime(reads: string[]): BookingRuntime {
  return {
    transact: (fn) =>
      fn({
        tx: { get: (p: string) => (reads.push(p), Promise.reject(new Error('stop'))) } as never,
        auditTx: undefined as never,
        now: () => NOW,
        newId: () => 'x',
      }),
    snapshot: (fn) => fn(EMPTY_READER),
    isContention: () => false,
    sleep: () => Promise.resolve(),
    random: () => 0.5,
  };
}

describe('sweepStuckChanges', () => {
  it('[R-EXM-038] retries only events changing for over 2 minutes, counts failures and missing events', async () => {
    const source: SweepSource = {
      changing: () => Promise.resolve([row(1, 1), row(2, 3), row(3, 5), row(4, 9)]),
      domainEventFor: (path) => Promise.resolve(path.endsWith('e3') ? undefined : 'd1'),
    };
    const reads: string[] = [];
    const logged: [string, unknown][] = [];
    const log = (m: string, d: unknown) => void logged.push([m, d]);
    const out = await sweepStuckChanges(source, runtime(reads), NOW, log);
    expect(out).toEqual({ retried: 0, failed: 2, missing: 1, skipped: 0 });
    expect(logged.map(([m]) => m)).toEqual([
      'sweeper: retry failed',
      'sweeper: no domain event for a changing event',
      'sweeper: retry failed',
    ]);
    expect(JSON.stringify(logged)).not.toContain('stop');
    expect(reads.map((p) => p.split('/').pop())).toEqual(['e2', 'e4']);
  });
});

describe('sweepStuckChanges (2)', () => {
  it('[R-EXM-038] nothing changing means nothing to do', async () => {
    const source: SweepSource = {
      changing: () => Promise.resolve([]),
      domainEventFor: () => Promise.reject(new Error('never')),
    };
    expect(await sweepStuckChanges(source, runtime([]), NOW)).toEqual({
      retried: 0,
      failed: 0,
      missing: 0,
      skipped: 0,
    });
  });

  it('[R-EXM-038] an event with no changingSince is skipped and logged, and the rest still run', async () => {
    const bad = { ...row(5, 9), changingSince: undefined } as unknown as ChangingRow;
    const source: SweepSource = {
      changing: () => Promise.resolve([bad, row(6, 9)]),
      domainEventFor: () => Promise.resolve('d1'),
    };
    const logged: string[] = [];
    const reads: string[] = [];
    const out = await sweepStuckChanges(source, runtime(reads), NOW, (m) => void logged.push(m));
    expect(out).toEqual({ retried: 0, failed: 1, missing: 0, skipped: 1 });
    expect(logged[0]).toBe('sweeper: changing event has no start time');
    expect(reads.map((p) => p.split('/').pop())).toEqual(['e6']);
  });
});
