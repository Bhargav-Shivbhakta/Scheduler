import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { checkDrop } from './drop';
import type { DropInput } from './drop';
import { MS_PER_HOUR } from './types';

const START = Date.UTC(2027, 2, 10, 18, 0);
const input = (over: Partial<DropInput> = {}): DropInput => ({
  workerId: 'w1',
  assigneeId: 'w1',
  event: { startsAt: START, endsAt: START + 3_000_000, status: 'locked' },
  unitPolicy: { lateDropHours: 24 },
  now: START - 48 * MS_PER_HOUR,
  ...over,
});

describe('checkDrop', () => {
  it('[R-DRP-001] allows the assignee to drop any time before the start', () => {
    expect(checkDrop(input())).toEqual({ ok: true, late: false });
    expect(checkDrop(input({ now: START - 1 }))).toEqual({ ok: true, late: true });
  });
  it('[R-DRP-002] refuses a drop once the event has started, start included', () => {
    expect(checkDrop(input({ now: START }))).toMatchObject({ ok: false, reason: 'EVENT_STARTED' });
    expect(checkDrop(input({ now: START + MS_PER_HOUR }))).toMatchObject({
      ok: false,
      reason: 'EVENT_STARTED',
    });
  });
  it('[R-DRP-001] refuses someone who does not hold the slot', () => {
    expect(checkDrop(input({ assigneeId: 'w2' }))).toMatchObject({
      ok: false,
      reason: 'NOT_ASSIGNEE',
    });
    expect(checkDrop(input({ assigneeId: null }))).toMatchObject({
      ok: false,
      reason: 'NOT_ASSIGNEE',
    });
  });
  it('[R-EXM-016] refuses a drop while an admin change is in progress', () => {
    const event = { startsAt: START, endsAt: START + 3_000_000, status: 'changing' as const };
    expect(checkDrop(input({ event }))).toMatchObject({ ok: false, reason: 'EVENT_CHANGING' });
  });
  it('[R-DRP-005] a drop less than 24 hours before the start is late', () => {
    expect(checkDrop(input({ now: START - 24 * MS_PER_HOUR + 1 }))).toEqual({
      ok: true,
      late: true,
    });
  });
});

describe('checkDrop (2)', () => {
  it('[R-DRP-006] a drop at exactly 24 hours or more before the start is not late', () => {
    expect(checkDrop(input({ now: START - 24 * MS_PER_HOUR }))).toEqual({ ok: true, late: false });
    expect(checkDrop(input({ now: START - 24 * MS_PER_HOUR - 1 }))).toEqual({
      ok: true,
      late: false,
    });
  });
  it('[R-DRP-005, R-DRP-006] property: late iff strictly inside lateDropHours', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 72 }),
        fc.integer({ min: 1, max: 100 * MS_PER_HOUR }),
        (hours, before) => {
          const r = checkDrop(input({ unitPolicy: { lateDropHours: hours }, now: START - before }));
          expect(r.late).toBe(before < hours * MS_PER_HOUR);
        },
      ),
    );
  });
});
