import { describe, expect, it, vi } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import {
  EVENT_PATH,
  END,
  KEY_A,
  MIN,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  iso,
  makeWorld,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const goodCode = (w: World, pid = 'w1', offset = 0) =>
  codeFor(KEY_A, 'e1', pid, windowOf(w.clock) + offset);
const go = (w: World, code: unknown, who = ctxOf('w1')) => checkIn(who, EVENT_PATH, code, w.deps);

describe('checkIn', () => {
  it('[R-CHK-011] saves the check-in with a timestamp and the method "code", moves the slot, audits and emits', async () => {
    const w = makeWorld();
    const out = await go(w, goodCode(w));
    expect(out).toEqual({
      checkinPath: checkinOf('w1'),
      status: 'present',
      method: 'code',
      at: iso(w.clock),
      existing: false,
    });
    const doc = w.store.at(checkinOf('w1'));
    expect(doc).toMatchObject({
      status: 'present',
      method: 'code',
      at: iso(w.clock),
      hostIds: ['h1'],
    });
    expect(doc?.['updatedBy']).toBe('system');
    expect(w.store.at(slotPath(1))).toMatchObject({
      state: 'checked_in',
      version: 3,
      updatedBy: 'system',
    });
    expect(w.store.at(slotPath(2))?.['state']).toBe('assigned');
    expect(auditDocs(w.store)).toHaveLength(1);
    expect(auditDocs(w.store)[0]).toMatchObject({
      action: 'attendance.checkedIn',
      actorId: 'w1',
      categories: ['attendance'],
    });
    expect(eventDocs(w.store)).toMatchObject([
      {
        type: 'attendance.checkedIn',
        payload: { personId: 'w1', method: 'code', path: checkinOf('w1') },
      },
    ]);
  });
});

describe('checkIn (2)', () => {
  it('[R-CHK-009] never stores, logs, audits or emits the code that was typed', async () => {
    const w = makeWorld();
    const code = goodCode(w);
    const wrong = goodCode(w, 'w1', 5);
    const logged: unknown[] = [];
    const spy = (...a: unknown[]) => void logged.push(a);
    const spies = (['log', 'error', 'warn', 'info'] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation(spy),
    );
    try {
      await codeOf(go(w, wrong));
      await go(w, code);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
    const all = JSON.stringify([...w.store.docs.entries(), logged]);
    expect(all).not.toContain(code);
    expect(all).not.toContain(wrong);
  });

  it("[R-CHK-006] another worker's valid code is refused with CODE_INVALID and changes nothing", async () => {
    const w = makeWorld();
    expect(await codeOf(go(w, goodCode(w, 'w2')))).toBe('CODE_INVALID');
    expect(w.store.at(checkinOf('w1'))).toBeUndefined();
    expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
  });

  it('[R-CHK-007] accepts the last code for 10 seconds into the next window and not at 10 seconds', async () => {
    const w = makeWorld();
    w.clock = Math.floor((START - 5 * MIN) / 60_000) * 60_000 + 9_999;
    expect(await codeOf(go(w, goodCode(w, 'w1', -1)))).toBe('OK');
    const w2 = makeWorld();
    w2.clock = Math.floor((START - 5 * MIN) / 60_000) * 60_000 + 10_000;
    expect(await codeOf(go(w2, goodCode(w2, 'w1', -1)))).toBe('CODE_INVALID');
    expect(await codeOf(go(w2, goodCode(w2, 'w1', 1)))).toBe('CODE_INVALID');
  });
});

describe('checkIn (3)', () => {
  it('[R-CHK-002] rejects check-in before the window opens and from the moment the event ends', async () => {
    const w = makeWorld();
    w.clock = START - 30 * MIN - 1;
    expect(await codeOf(go(w, goodCode(w)))).toBe('CODE_INVALID');
    w.clock = END;
    expect(await codeOf(go(w, goodCode(w)))).toBe('CODE_INVALID');
    w.clock = END - 1;
    expect(await codeOf(go(w, goodCode(w)))).toBe('OK');
  });

  it('[R-CHK-012] a worker with no slot in the event is rejected, even with a code for themself', async () => {
    const w = makeWorld();
    expect(await codeOf(go(w, goodCode(w, 'w9'), ctxOf('w9')))).toBe('NOT_ASSIGNED');
    expect(await codeOf(go(w, goodCode(w, 'w1'), ctxOf('h1', 'host')))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(go(w, goodCode(w, 'w1'), ctxOf('w1', 'worker', 'o2')))).toBe(
      'NOT_AUTHORIZED',
    );
  });

  it('[R-CHK-017] a worker with no valid code cannot check in: a guess, a stale code and a malformed code fail', async () => {
    const w = makeWorld();
    const absent = [goodCode(w, 'w2'), goodCode(w, 'w1', -2)]; // valid, but not for this worker now
    for (const guess of ['000000', 'abcdef', '12345', '1234567', '', ' 123456', ...absent]) {
      expect(await codeOf(go(w, guess))).toBe('CODE_INVALID');
      w.clock += MIN; // a minute apart, so the rate limit does not stop the next guess
    }
    expect(await codeOf(go(w, 123456))).toBe('INVALID_INPUT');
    expect(await codeOf(go(w, null))).toBe('INVALID_INPUT');
    expect(w.store.at(checkinOf('w1'))).toBeUndefined();
    expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
  });
});

describe('checkIn (4)', () => {
  it('[R-CHK-013] a second check-in changes nothing and returns the first timestamp', async () => {
    const w = makeWorld();
    await go(w, goodCode(w));
    const first = w.store.at(checkinOf('w1'));
    w.clock += 3 * MIN;
    const again = await go(w, goodCode(w));
    expect(again).toMatchObject({ existing: true, at: first?.['at'], method: 'code' });
    expect(await go(w, 'not-a-code')).toMatchObject({ existing: true });
    expect(w.store.at(checkinOf('w1'))).toEqual(first);
    expect(auditDocs(w.store)).toHaveLength(1);
    expect(eventDocs(w.store)).toHaveLength(1);
    expect(w.store.at(slotPath(1))?.['version']).toBe(3);
  });

  it('a checked-in slot without a record, or a no_show slot, cannot be checked in by code', async () => {
    const w = makeWorld();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
    expect(await codeOf(go(w, goodCode(w)))).toBe('CODE_INVALID');
    w.store.seed(slotPath(2), { ...w.store.at(slotPath(2)), state: 'no_show' });
    expect(await codeOf(go(w, goodCode(w, 'w2'), ctxOf('w2')))).toBe('CODE_INVALID');
  });
});

describe('checkIn (5)', () => {
  it("keeps firstCodeShownAt from the host's first view", async () => {
    const w = makeWorld();
    w.store.seed(checkinOf('w1'), {
      eventId: 'e1',
      personId: 'w1',
      unitId: 'u1',
      hostIds: ['h1'],
      status: 'pending',
      method: null,
      at: null,
      hostConfirmedAt: null,
      confirmedBy: null,
      reasonCode: null,
      firstCodeShownAt: iso(w.clock - MIN),
      contest: null,
      correction: null,
      updatedAt: iso(w.clock - MIN),
      updatedBy: 'system',
    });
    await go(w, goodCode(w));
    expect(w.store.at(checkinOf('w1'))?.['firstCodeShownAt']).toBe(iso(w.clock - MIN));
  });

  it('refuses a missing or bad key and a bad path before counting an attempt', async () => {
    const w = makeWorld();
    w.keys = { current: { id: 'k', secret: new Uint8Array(1) } };
    expect(await codeOf(go(w, '123456'))).toBe('KEY_INVALID');
    expect(await codeOf(checkIn(ctxOf('w1'), 'orgs/o1', '123456', w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(checkIn('x', EVENT_PATH, '123456', w.deps))).toBe('INVALID_INPUT');
    expect(w.attempts).toBe(0);
  });
});
