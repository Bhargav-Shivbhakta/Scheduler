import { describe, expect, it } from 'vitest';
import { closeOutAttendance } from './close-out';
import { CLOSES, makeWorld, markRan, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';
import { storeSource } from './testing.sweep.fakes';

const AFTER = CLOSES;
const LIMITS = { pageSize: 2, maxPages: 2 };
const STUCK = ['w1', 'w2', 'w3', 'w4', 'w5'];
const WORKERS = [...STUCK, 'w6', 'w7'];

function stuckWorld(): World {
  const w = makeWorld(WORKERS);
  markRan(w);
  w.clock = AFTER;
  for (const p of STUCK) w.store.seed(`orgs/o1/people/${p}/booking/t1`, { broken: true });
  return w;
}

describe('stuck rows in the close-out sweep (T-48)', () => {
  it('[R-CHK-033] more stuck rows than one run can read cannot starve a later event', async () => {
    const w = stuckWorld();
    const logged: [string, Record<string, string>][] = [];
    const log = (m: string, d: Record<string, string>) => void logged.push([m, d]);
    const run = () => closeOutAttendance(storeSource(w), w.runtime, new Date(w.clock), log, LIMITS);
    expect(await run()).toMatchObject({ checked: 4, recorded: 0, failed: 4, truncated: true });
    expect(await run()).toMatchObject({ recorded: 0, failed: 4 });
    const third = await run();
    expect(third).toMatchObject({ recorded: 0, failed: 4, blocked: 4 });
    const fourth = await run();
    expect(fourth).toMatchObject({ recorded: 2, failed: 1, blocked: 4, truncated: false });
    expect(w.store.at(slotPath(6))?.['state']).toBe('no_show');
    expect(w.store.at(slotPath(7))?.['state']).toBe('no_show');
    expect(w.store.at(slotPath(1))).toMatchObject({ closeOutBlocked: true, closeOutAttempts: 3 });
    expect(w.store.at(slotPath(5))).toMatchObject({ closeOutBlocked: false, closeOutAttempts: 1 });
    expect(logged.filter(([m]) => m === 'close-out: row blocked')).toHaveLength(4);
    expect(logged.at(-1)).toEqual(['close-out: rows blocked', { count: '4' }]);
  });

  it('[R-CHK-033] a blocked row is never read again, and a failure to count it is logged', async () => {
    const w = stuckWorld();
    const logged: string[] = [];
    const log = (m: string) => void logged.push(m);
    const source = storeSource(w);
    const broken = { ...w.runtime, transact: () => Promise.reject(new Error('down')) };
    const out = await closeOutAttendance(source, broken, new Date(w.clock), log, LIMITS);
    expect(out).toMatchObject({ failed: 4, blocked: 0 });
    expect(logged.filter((m) => m === 'close-out: attempt not counted')).toHaveLength(4);
    expect(w.store.at(slotPath(1))?.['closeOutAttempts']).toBeUndefined();
  });
});
