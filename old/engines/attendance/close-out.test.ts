import { describe, expect, it } from 'vitest';
import { closeOutAttendance, MAX_PAGES, PAGE_SIZE } from './close-out';
import type { CloseOutSource, DuePage } from './close-out';
import { CLOSES, EVENT_PATH, MIN, iso, makeWorld, markRan, slotPath } from './testing.fakes';

const AFTER = CLOSES;
const row = (personId: string, n = 1) => ({
  eventPath: EVENT_PATH,
  personId,
  slotPath: slotPath(n),
});

/** A source that serves the given pages in order and records each call. */
const source = (pages: DuePage[]): CloseOutSource & { calls: unknown[][] } => {
  const calls: unknown[][] = [];
  return {
    calls,
    dueWorkers: (endedBy, after, limit) => {
      calls.push([endedBy, after, limit]);
      return Promise.resolve(pages.shift() ?? { rows: [] });
    },
    blockedCount: () => Promise.resolve(0),
  };
};

describe('closeOutAttendance', () => {
  it('[R-CHK-033] records every worker still assigned once check-in has closed, and no sooner', async () => {
    const w = makeWorld();
    markRan(w);
    w.clock = AFTER + MIN;
    const s = source([{ rows: [row('w1'), row('w2')] }]);
    const out = await closeOutAttendance(s, w.runtime, new Date(w.clock));
    expect(out).toEqual({ checked: 2, recorded: 2, failed: 0, blocked: 0, truncated: false });
    expect(s.calls[0]).toEqual([iso(w.clock), undefined, PAGE_SIZE]);
    const again = source([{ rows: [row('w1'), row('w2')] }]);
    expect(await closeOutAttendance(again, w.runtime, new Date(w.clock))).toMatchObject({
      recorded: 0,
      failed: 0,
    });
  });

  it('[R-CHK-033] has no look-back limit: an event that closed a month ago is still closed out', async () => {
    const w = makeWorld();
    markRan(w);
    w.clock = AFTER + 30 * 24 * 60 * MIN;
    const s = source([{ rows: [row('w1')] }]);
    expect(await closeOutAttendance(s, w.runtime, new Date(w.clock))).toMatchObject({
      recorded: 1,
    });
    expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
  });

  it('goes on to the next page and stops at the page cap, reporting truncation', async () => {
    const w = makeWorld();
    markRan(w);
    w.clock = AFTER;
    const s = source([{ rows: [], next: 'p1' }, { rows: [row('w1')] }]);
    const out = await closeOutAttendance(s, w.runtime, new Date(w.clock));
    expect(out).toMatchObject({ checked: 1, recorded: 1, truncated: false });
    expect(s.calls[1]).toEqual([expect.anything(), 'p1', PAGE_SIZE]);
    const endless = source(Array.from({ length: MAX_PAGES + 1 }, () => ({ rows: [], next: 'p' })));
    expect(await closeOutAttendance(endless, w.runtime, new Date(w.clock))).toMatchObject({
      truncated: true,
    });
    expect(endless.calls).toHaveLength(MAX_PAGES);
  });
});

describe('closeOutAttendance failures', () => {
  it('a failing worker never stops the rest, and only fixed words are logged', async () => {
    const w = makeWorld(['w1', 'w2', 'w3']);
    markRan(w);
    w.clock = AFTER;
    w.store.seed('orgs/o1/people/w2/booking/t1', { broken: true });
    const logged: [string, Record<string, string>][] = [];
    const s = source([{ rows: [row('w1'), row('w2'), row('w3')] }]);
    const log = (m: string, d: Record<string, string>) => void logged.push([m, d]);
    const out = await closeOutAttendance(s, w.runtime, new Date(w.clock), log);
    expect(out).toMatchObject({ checked: 3, recorded: 2, failed: 1 });
    expect(logged).toEqual([
      ['close-out: worker failed', { path: EVENT_PATH, error: 'RECORD_INVALID' }],
    ]);
  });

  it('logs a failure with no usable code or name as a plain Error', async () => {
    const w = makeWorld();
    w.clock = AFTER;
    const logged: Record<string, string>[] = [];
    const runtime = { ...w.runtime, transact: () => Promise.reject(null) };
    const s = source([{ rows: [row('w1')] }]);
    await closeOutAttendance(s, runtime, new Date(w.clock), (_m, d) => void logged.push(d));
    expect(logged[0]).toEqual({ path: EVENT_PATH, error: 'Error' });
    expect(logged).toHaveLength(2);
  });

  it('logs to the console by default', async () => {
    const w = makeWorld();
    w.clock = AFTER;
    const seen: unknown[] = [];
    const orig = console.error;
    console.error = (...a: unknown[]) => void seen.push(a);
    try {
      const runtime = { ...w.runtime, transact: () => Promise.reject(new Error('x')) };
      await closeOutAttendance(source([{ rows: [row('w1')] }]), runtime, new Date(w.clock));
    } finally {
      console.error = orig;
    }
    expect(seen).toHaveLength(2);
  });
});
