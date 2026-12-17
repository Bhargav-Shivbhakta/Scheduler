import { describe, expect, it } from 'vitest';
import { closeOutAttendance, MAX_PAGES, PAGE_SIZE } from './close-out';
import type { CloseOutSource } from './close-out';
import {} from './check-in';
import {} from './no-check-in';
import { EVENT_PATH, END, MIN, iso, makeWorld } from './testing.fakes';

const AFTER = END + 15 * MIN;

const source = (
  events: string[][],
  holders = ['w1', 'w2'],
): CloseOutSource & { calls: unknown[] } => {
  const calls: unknown[] = [];
  return {
    calls,
    endedEvents: (range, after, limit) => {
      calls.push([range, after, limit]);
      return Promise.resolve(events.shift() ?? []);
    },
    holders: () => Promise.resolve(holders),
  };
};

describe('closeOutAttendance', () => {
  it('[R-CHK-015] records every assigned worker of events that ended between 15 minutes and 24 hours ago', async () => {
    const w = makeWorld();
    w.clock = AFTER + MIN;
    const s = source([[EVENT_PATH]]);
    const out = await closeOutAttendance(s, w.runtime, new Date(w.clock));
    expect(out).toEqual({ events: 1, recorded: 2, failed: 0, truncated: false });
    expect(s.calls[0]).toEqual([
      { from: iso(w.clock - 24 * 60 * MIN - 15 * MIN), to: iso(w.clock - 15 * MIN + 1) },
      undefined,
      PAGE_SIZE,
    ]);
    const again = await closeOutAttendance(source([[EVENT_PATH]]), w.runtime, new Date(w.clock));
    expect(again).toMatchObject({ recorded: 0, failed: 0 });
  });

  it('goes on to the next page and stops at the page cap, reporting truncation', async () => {
    const w = makeWorld();
    w.clock = AFTER;
    const full = Array.from({ length: PAGE_SIZE }, () => EVENT_PATH);
    const pages = [full, [EVENT_PATH]];
    const s = source(pages, []);
    const out = await closeOutAttendance(s, w.runtime, new Date(w.clock));
    expect(out).toMatchObject({ events: PAGE_SIZE + 1, truncated: false });
    expect(s.calls[1]).toMatchObject([expect.anything(), EVENT_PATH, PAGE_SIZE]);
    const endless = source(
      Array.from({ length: MAX_PAGES + 1 }, () => full),
      [],
    );
    const capped = await closeOutAttendance(endless, w.runtime, new Date(w.clock));
    expect(capped).toMatchObject({ events: MAX_PAGES * PAGE_SIZE, truncated: true });
  });
});

describe('closeOutAttendance (2)', () => {
  it('a failing worker or event never stops the rest, and only fixed words are logged', async () => {
    const w = makeWorld(['w1', 'w2', 'w3']);
    w.clock = AFTER;
    w.store.seed('orgs/o1/people/w2/booking/t1', { broken: true });
    const logged: [string, Record<string, string>][] = [];
    const s: CloseOutSource = {
      endedEvents: (_r, after) =>
        Promise.resolve(after === undefined ? [EVENT_PATH, 'orgs/o1/units/u1/events/e9'] : []),
      holders: (path) =>
        path.endsWith('e9')
          ? Promise.reject(new Error('secret detail'))
          : Promise.resolve(['w1', 'w2', 'w3']),
    };
    const out = await closeOutAttendance(
      s,
      w.runtime,
      new Date(w.clock),
      (m, d) => void logged.push([m, d]),
    );
    expect(out).toMatchObject({ events: 2, recorded: 2, failed: 2 });
    expect(logged.map(([m]) => m)).toEqual(['close-out: worker failed', 'close-out: event failed']);
    expect(JSON.stringify(logged)).not.toContain('secret detail');
    expect(logged[0]?.[1]['error']).toBe('RECORD_INVALID');
    expect(logged[1]?.[1]['error']).toBe('Error');
  });
});

describe('closeOutAttendance (3)', () => {
  it('logs a failure with no usable code or name as a plain Error', async () => {
    const w = makeWorld();
    w.clock = AFTER;
    const logged: Record<string, string>[] = [];
    const s: CloseOutSource = {
      endedEvents: (_r, a) => Promise.resolve(a ? [] : [EVENT_PATH]),
      holders: () => Promise.reject(null),
    };
    await closeOutAttendance(s, w.runtime, new Date(w.clock), (_m, d) => void logged.push(d));
    expect(logged).toEqual([{ path: EVENT_PATH, error: 'Error' }]);
  });

  it('logs to the console by default', async () => {
    const w = makeWorld();
    w.clock = AFTER;
    const seen: unknown[] = [];
    const orig = console.error;
    console.error = (...a: unknown[]) => void seen.push(a);
    try {
      const s: CloseOutSource = {
        endedEvents: () => Promise.resolve([EVENT_PATH]),
        holders: () => Promise.reject(new Error('x')),
      };
      await closeOutAttendance(
        { ...s, endedEvents: (_r, a) => Promise.resolve(a ? [] : [EVENT_PATH]) },
        w.runtime,
        new Date(w.clock),
      );
    } finally {
      console.error = orig;
    }
    expect(seen).toHaveLength(1);
  });
});
