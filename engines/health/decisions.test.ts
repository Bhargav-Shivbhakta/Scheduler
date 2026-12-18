import { expect, it } from 'vitest';
import { decideCloseOut, decideRebuild, decideRequeue, mayDelete } from './decisions';
import type { CloseOutRow, WorkEntry } from './decisions';

const H = 3_600_000;
const NOW = Date.parse('2027-02-03T10:00:00Z');
const rowOf = (over: Partial<CloseOutRow>): CloseOutRow => row(over);
const row = (over: Partial<CloseOutRow> = {}): CloseOutRow => ({
  checkInRan: true,
  substitutionPending: false,
  closeOutBlocked: false,
  bookingMatches: true,
  checkInClosesAtMs: NOW - 23 * H,
  endsAtMs: NOW - 22 * H,
  ...over,
});

it('[R-HLT-012] a row that closed 23 h ago is closed, one that closed 25 h ago is listed', () => {
  expect(decideCloseOut(row(), NOW)).toEqual({ action: 'close', lateCopy: false });
  expect(decideCloseOut(row({ checkInClosesAtMs: NOW - 25 * H }), NOW)).toEqual({
    action: 'list',
    reason: 'too_old',
  });
});

it('[R-HLT-012] exactly 24 h still closes; one millisecond more is listed', () => {
  expect(decideCloseOut(row({ checkInClosesAtMs: NOW - 24 * H }), NOW).action).toBe('close');
  expect(decideCloseOut(row({ checkInClosesAtMs: NOW - 24 * H - 1 }), NOW).action).toBe('list');
});

it('[R-HLT-012] after the host window (endsAt + 24 h) the late no-show copy is used', () => {
  const late = row({ endsAtMs: NOW - 24 * H - 1, checkInClosesAtMs: NOW - 24 * H });
  expect(decideCloseOut(late, NOW)).toEqual({ action: 'close', lateCopy: true });
  expect(decideCloseOut(row({ endsAtMs: NOW - 24 * H }), NOW)).toEqual({
    action: 'close',
    lateCopy: false,
  });
});

it('[R-HLT-003] rows that are not mechanical are listed and never closed', () => {
  expect(decideCloseOut(row({ checkInRan: false }), NOW)).toEqual({
    action: 'list',
    reason: 'not_run',
  });
  expect(decideCloseOut(row({ substitutionPending: true }), NOW)).toEqual({
    action: 'list',
    reason: 'substitution_pending',
  });
  expect(decideCloseOut(row({ closeOutBlocked: true }), NOW)).toEqual({
    action: 'list',
    reason: 'blocked',
  });
  expect(decideCloseOut(row({ bookingMatches: false }), NOW)).toEqual({
    action: 'list',
    reason: 'mismatch',
  });
});

const e = (slot: string, minutes: number, excluded = false): WorkEntry => ({
  slotPath: `s/${slot}`,
  unitId: 'u1',
  minutes,
  excluded,
});

it('[R-HLT-004] a ledger missing an entry, with an extra entry, or a wrong excluded flag is rebuilt', () => {
  const want = [e('a', 60), e('b', 90)];
  expect(decideRebuild([e('a', 60)], want, want)).toEqual({ action: 'rebuild', expected: want });
  expect(decideRebuild([...want, e('c', 30)], want, want)).toEqual({
    action: 'rebuild',
    expected: want,
  });
  expect(decideRebuild([e('a', 60), e('b', 90, true)], want, want)).toEqual({
    action: 'rebuild',
    expected: want,
  });
  expect(decideRebuild([e('b', 90), e('a', 60)], want, want)).toEqual({ action: 'ok' });
});

it('[R-HLT-004] when the assignment and the booking record disagree it goes to ops and nothing is rebuilt', () => {
  expect(decideRebuild([e('a', 60)], [e('a', 60)], [e('a', 90)])).toEqual({ action: 'ops' });
  expect(decideRebuild([], [e('a', 60)], [])).toEqual({ action: 'ops' });
});

it('[R-HLT-005] a missing required notice is re-queued; a competitive alert never; a stale one is expired', () => {
  const base = { competitive: false, required: true, queuedOrSent: false };
  expect(decideRequeue(base, NOW)).toBe('requeue');
  expect(decideRequeue({ ...base, competitive: true }, NOW)).toBe('never');
  expect(decideRequeue({ ...base, queuedOrSent: true }, NOW)).toBe('skip');
  expect(decideRequeue({ ...base, required: false }, NOW)).toBe('skip');
  expect(decideRequeue({ ...base, sendByMs: NOW - 1 }, NOW)).toBe('expired');
  expect(decideRequeue({ ...base, sendByMs: NOW }, NOW)).toBe('requeue');
});

it('[R-HLT-006] only a file readable as free may be deleted; unreadable counts as held', () => {
  expect(mayDelete('free')).toBe(true);
  expect(mayDelete('held')).toBe(false);
  expect(mayDelete('unreadable')).toBe(false);
});

it('[R-HLT-012] a midnight-crossing event row is judged by absolute time, not by calendar day', () => {
  const closes = Date.parse('2027-02-03T07:50:00Z'); // 23:50 PST the evening before
  const row = { checkInClosesAtMs: closes, endsAtMs: closes + 3_600_000 };
  const now = Date.parse('2027-02-04T07:50:00Z');
  expect(decideCloseOut(rowOf(row), now).action).toBe('close');
  expect(decideCloseOut(rowOf(row), now + 1).action).toBe('list');
});
