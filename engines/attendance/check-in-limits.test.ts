import { describe, expect, it } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import { EVENT_PATH, KEY_A, codeOf, ctxOf, makeWorld, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';

const goodCode = (w: World, pid = 'w1', offset = 0) =>
  codeFor(KEY_A, 'e1', pid, windowOf(w.clock) + offset);
const go = (w: World, code: unknown, who = ctxOf('w1')) => checkIn(who, EVENT_PATH, code, w.deps);

describe('check-in rate limit', () => {
  it('[R-CHK-008] allows 5 attempts a minute per person and answers the 6th with RATE_LIMITED', async () => {
    const w = makeWorld();
    for (let i = 0; i < 5; i += 1) expect(await codeOf(go(w, '000000'))).toBe('CODE_INVALID');
    expect(await codeOf(go(w, goodCode(w)))).toBe('RATE_LIMITED');
    expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
    w.clock += 59_999;
    expect(await codeOf(go(w, goodCode(w)))).toBe('RATE_LIMITED');
    w.clock += 1;
    expect(await codeOf(go(w, goodCode(w)))).toBe('OK');
  });

  it('[R-CHK-008] counts each person separately and stores instants only, never what was typed', async () => {
    const w = makeWorld();
    for (let i = 0; i < 5; i += 1) await codeOf(go(w, '000000'));
    expect(await codeOf(go(w, goodCode(w, 'w2'), ctxOf('w2')))).toBe('OK');
    const counter = w.store.at('orgs/o1/rateLimits/w1_checkin');
    expect(Object.keys(counter ?? {}).sort()).toEqual(['attempts', 'updatedAt']);
    expect(JSON.stringify(counter)).not.toContain('000000');
  });

  it('refuses a stored counter that is not valid', async () => {
    const w = makeWorld();
    w.store.seed('orgs/o1/rateLimits/w1_checkin', { attempts: 'x' });
    expect(await codeOf(go(w, '000000'))).toBe('RECORD_INVALID');
    w.store.seed('orgs/o1/rateLimits/w1_checkin', { attempts: [1, 2, 3, 4, 5, 6] });
    expect(await codeOf(go(w, '000000'))).toBe('RECORD_INVALID');
    w.store.seed('orgs/o1/rateLimits/w1_checkin', { attempts: [1.5] });
    expect(await codeOf(go(w, '000000'))).toBe('RECORD_INVALID');
    w.store.seed('orgs/o1/rateLimits/w1_checkin', 5 as never);
    expect(await codeOf(go(w, '000000'))).toBe('RECORD_INVALID');
  });
});

describe('transaction retries', () => {
  it('retries contention with back-off and then succeeds', async () => {
    const w = makeWorld();
    w.contend.add(2).add(3);
    expect(await codeOf(go(w, goodCode(w)))).toBe('OK');
    expect(w.sleeps).toEqual([15, 30]);
  });

  it('gives up with BUSY_RETRY after 5 retries', async () => {
    const w = makeWorld();
    for (let i = 2; i <= 9; i += 1) w.contend.add(i);
    expect(await codeOf(go(w, goodCode(w)))).toBe('BUSY_RETRY');
    expect(w.sleeps).toHaveLength(5);
  });

  it('refuses a jitter outside [0, 1)', async () => {
    const w = makeWorld();
    w.contend.add(2);
    w.jitter = 1;
    expect(await codeOf(go(w, goodCode(w)))).toBe('INVALID_INPUT');
  });

  it('refuses an invalid clock', async () => {
    const w = makeWorld();
    w.clock = Number.NaN;
    expect(await codeOf(go(w, '123456'))).toBe('INVALID_INPUT');
  });
});
