import { AttendanceError } from '@scheduler/engine-attendance';
import type { CodeKeyPort } from '@scheduler/engine-attendance';
import { BookingError } from '@scheduler/engine-booking';
import type { BookingRuntime } from '@scheduler/engine-booking';
import type { Ctx } from '@scheduler/engine-identity';
import { describe, expect, it } from 'vitest';
import {
  attendanceCallableCode,
  attendanceCheckIn,
  attendanceCheckins,
  attendanceCode,
  attendanceConfirm,
  attendanceContest,
  attendanceCorrect,
  runCloseOut,
} from './attendance-handlers';
import type { AttendanceRuntimes } from './attendance-handlers';

const EVENT = 'orgs/o1/units/u1/events/e1';
const CHECKIN = 'orgs/o1/units/u1/checkins/e1_w1';
const KEYS: CodeKeyPort = {
  load: () => Promise.resolve({ current: { id: 'k1', secret: new Uint8Array(32).fill(1) } }),
};

/** A runtime whose transactions stop at the first read, recording the path read. */
function probe(reads: string[] = []): BookingRuntime {
  const get = (path: string) => (reads.push(path), Promise.reject(new Error('stop')));
  return {
    transact: (fn) =>
      fn({
        tx: { get } as never,
        auditTx: undefined as never,
        now: () => new Date(0),
        newId: () => 'x',
      }),
    snapshot: (fn) =>
      fn({
        get: () => Promise.resolve(undefined),
        listAll: () => Promise.resolve([]),
        now: () => new Date(0),
      }),
    isContention: () => false,
    sleep: () => Promise.resolve(),
    random: () => 0.5,
  };
}

const ctx: Ctx = {
  orgId: 'o1',
  pid: 'p1',
  oa: false,
  units: { u1: ['host', 'worker', 'unit_admin'] },
};
const rt = (reads: string[] = []): AttendanceRuntimes => ({
  identity: { transact: () => Promise.resolve(ctx) } as never,
  booking: probe(reads),
  keys: KEYS,
});

describe('attendanceCallableCode', () => {
  it('maps typed refusals to callable codes and keeps the app code', () => {
    expect(attendanceCallableCode(new AttendanceError('RATE_LIMITED', 'slow.'))).toEqual({
      code: 'resource-exhausted',
      message: 'slow.',
      appCode: 'RATE_LIMITED',
    });
    expect(attendanceCallableCode(new AttendanceError('CODE_INVALID', 'x')).code).toBe(
      'failed-precondition',
    );
    expect(attendanceCallableCode(new AttendanceError('INVALID_INPUT', 'x')).code).toBe(
      'invalid-argument',
    );
    expect(attendanceCallableCode(new AttendanceError('BUSY_RETRY', 'x')).code).toBe('aborted');
  });

  it('never shows a stored record or key failure, and passes Booking and other errors on', () => {
    for (const code of ['RECORD_INVALID', 'KEY_INVALID'] as const)
      expect(attendanceCallableCode(new AttendanceError(code, 'secret detail'))).toMatchObject({
        code: 'internal',
        message: 'Something went wrong. Try again.',
      });
    expect(attendanceCallableCode(new BookingError('SLOT_STATE', 'no.'))).toMatchObject({
      appCode: 'SLOT_STATE',
    });
    expect(attendanceCallableCode(new Error('secret detail'))).toMatchObject({ code: 'internal' });
  });
});

describe('attendance callables: request shape', () => {
  const calls: [string, (d: unknown) => Promise<unknown>][] = [
    ['code', (d) => attendanceCode('t', d, rt())],
    ['checkIn', (d) => attendanceCheckIn('t', d, rt())],
    ['confirm', (d) => attendanceConfirm('t', d, rt())],
    ['contest', (d) => attendanceContest('t', d, rt())],
    ['correct', (d) => attendanceCorrect('t', d, rt())],
    ['checkins', (d) => attendanceCheckins('t', d, rt())],
  ];

  it('refuse anything that is not exactly the fields of the call, before touching a document', async () => {
    for (const [name, call] of calls)
      for (const bad of [undefined, null, [], {}, { eventPath: 5 }, { extra: 1, eventPath: EVENT }])
        await expect(call(bad), name).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('refuse a path that is not text', async () => {
    await expect(attendanceCode('t', { eventPath: 5, personId: 'w1' }, rt())).rejects.toMatchObject(
      { code: 'INVALID_INPUT' },
    );
    await expect(
      attendanceContest('t', { checkinPath: 5, reasonCode: 'other' }, rt()),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});

describe('attendance callables: routing', () => {
  it('each call reaches its engine function with the caller resolved from the token', async () => {
    const reads: string[] = [];
    const go = (p: Promise<unknown>) => p.catch(() => undefined);
    await go(attendanceCode('t', { eventPath: EVENT, personId: 'w1' }, rt(reads)));
    await go(attendanceCheckIn('t', { eventPath: EVENT, code: '123456' }, rt(reads)));
    await go(
      attendanceConfirm(
        't',
        { eventPath: EVENT, personIds: ['w1'], reasonCode: 'other' },
        rt(reads),
      ),
    );
    await go(attendanceContest('t', { checkinPath: CHECKIN, reasonCode: 'other' }, rt(reads)));
    await go(
      attendanceCorrect(
        't',
        { checkinPath: CHECKIN, outcome: 'present', reasonCode: 'record_error' },
        rt(reads),
      ),
    );
    expect(reads.filter((p) => p === EVENT)).toHaveLength(2);
    expect(reads.filter((p) => p === 'orgs/o1/rateLimits/p1_checkin')).toHaveLength(1);
    expect(reads.filter((p) => p === CHECKIN)).toHaveLength(2);
  });

  it('the admin read goes through the audited function, and the close-out job runs the engine', async () => {
    await expect(attendanceCheckins('t', { eventPath: EVENT }, rt())).rejects.toThrow();
    const source = {
      dueWorkers: () => Promise.resolve({ rows: [] }),
      blockedCount: () => Promise.resolve(0),
    };
    expect(await runCloseOut(source, probe(), new Date(0))).toEqual({
      checked: 0,
      recorded: 0,
      failed: 0,
      blocked: 0,
      truncated: false,
    });
  });
});
