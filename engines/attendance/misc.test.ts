import { describe, expect, it } from 'vitest';
import { AttendanceError, isAttendanceError } from './errors';
import { loadCheckin } from './slot';
import { parseCheckinPath, parseEventPath } from './paths';
import { nowMs } from './validate';
import { checkinOf, makeWorld, iso, START, codeOf } from './testing.fakes';

const doc = (over: Record<string, unknown> = {}) => ({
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
  firstCodeShownAt: iso(START),
  contest: null,
  correction: null,
  updatedAt: iso(START),
  updatedBy: 'system',
  ...over,
});
const ref = { orgId: 'o1', unitId: 'u1', eventId: 'e1' };

describe('small helpers', () => {
  it('recognises its own errors', () => {
    expect(isAttendanceError(new AttendanceError('CODE_INVALID', 'x'))).toBe(true);
    expect(isAttendanceError(new Error('x'))).toBe(false);
  });

  it('refuses __proto__ as an ID in a path', () => {
    expect(() => parseEventPath('orgs/o1/units/u1/events/__proto__')).toThrow(/not valid/);
    expect(() => parseCheckinPath('orgs/o1/units/__proto__/checkins/e1_w1')).toThrow(/not valid/);
    expect(() => parseEventPath(42)).toThrow(/not valid/);
    expect(parseCheckinPath('orgs/o1/units/u1/checkins/e1_w1').id).toBe('e1_w1');
  });

  it('needs a real clock', () => {
    expect(() => nowMs(undefined)).toThrow(/clock/);
    expect(() => nowMs(() => new Date('x'))).toThrow(/clock/);
  });
});

describe('small helpers (2)', () => {
  it('loadCheckin refuses a record whose copies disagree with its path, and a malformed one', async () => {
    const w = makeWorld();
    const load = () => w.runtime.transact((s) => loadCheckin(s.tx, ref, 'w1'));
    expect(await load()).toBeUndefined();
    for (const bad of [{ eventId: 'e2' }, { personId: 'w2' }, { unitId: 'u2' }]) {
      w.store.seed(checkinOf('w1'), doc(bad));
      expect(await codeOf(load())).toBe('RECORD_INVALID');
    }
    for (const bad of [
      { hostIds: 'h1' },
      { method: 'telepathy' },
      { at: 'noon' },
      { confirmedBy: '../x' },
      { reasonCode: 'Not A Code' },
      { contest: { at: 'x' } },
      { correction: { at: iso(START) } },
      { updatedAt: null },
    ]) {
      w.store.seed(checkinOf('w1'), doc(bad));
      expect(await codeOf(load())).toBe('RECORD_INVALID');
    }
    w.store.seed(checkinOf('w1'), doc());
    expect((await load())?.status).toBe('pending');
  });
});
