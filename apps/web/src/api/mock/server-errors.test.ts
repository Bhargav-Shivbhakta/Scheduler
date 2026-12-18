import { expect, it } from 'vitest';
import { ApiError } from '../errors';
import { ERROR_CODES, type CallableName, type ErrorCode } from '../types';
import { parseFailure } from './failures';
import { make } from './test-kit';

const CALLS: readonly CallableName[] = [
  'slots.listOpen',
  'slots.listMine',
  'slots.claim',
  'slots.drop',
  'slots.hold',
  'busy.list',
  'busy.add',
  'busy.remove',
  'attendance.checkIn',
  'hours.mine',
  'prefs.get',
  'prefs.update',
  'calendar.rotateToken',
  'calendar.revoke',
  'enrolment.confirm',
  'enrolment.status',
];

it.each([...ERROR_CODES, 'NETWORK'] as ErrorCode[])(
  '%s can be returned by every callable',
  async (code) => {
    const server = make();
    for (const name of CALLS) {
      server.failNext(name, code);
      await expect(server.call(name, {})).rejects.toMatchObject({ code });
    }
  },
);

it('fails only the number of times asked, then answers normally', async () => {
  const server = make();
  server.failNext('hours.mine', 'BUSY_RETRY', 2);
  await expect(server.call('hours.mine', {})).rejects.toBeInstanceOf(ApiError);
  await expect(server.call('hours.mine', {})).rejects.toBeInstanceOf(ApiError);
  await expect(server.call('hours.mine', {})).resolves.toMatchObject({ limitMinutes: 1200 });
});

it('attaches the details the real server sends', async () => {
  const server = make();
  server.failNext('slots.claim', 'SLOT_TAKEN');
  server.failNext('slots.claim', 'NOT_ELIGIBLE');
  server.failNext('slots.claim', 'NEEDS_HOUR_REASON');
  server.failNext('slots.claim', 'RATE_LIMITED');
  server.failNext('slots.hold', 'HOLD_NOT_ALLOWED', 1, 'DAILY_LIMIT');
  const taken = await server.call('slots.claim', {}).catch((e: ApiError) => e);
  expect((taken as ApiError).details.similar?.length).toBeGreaterThan(0);
  const reason = await server.call('slots.claim', {}).catch((e: ApiError) => e);
  expect((reason as ApiError).details.reason).toBe('TIME_CONFLICT');
  const numbers = await server.call('slots.claim', {}).catch((e: ApiError) => e);
  expect((numbers as ApiError).details.overCap?.limitMinutes).toBe(1200);
  const wait = await server.call('slots.claim', {}).catch((e: ApiError) => e);
  expect((wait as ApiError).details.retryAfterMs).toBe(3000);
  expect((wait as ApiError).message).toContain('Try again in 3 seconds.');
  const hold = await server.call('slots.hold', {}).catch((e: ApiError) => e);
  expect((hold as ApiError).details.reason).toBe('DAILY_LIMIT');
});

it('parses failure switches from the page address and ignores bad ones', () => {
  expect(parseFailure('slots.claim:SLOT_TAKEN:2')).toMatchObject({
    code: 'SLOT_TAKEN',
    remaining: 2,
  });
  expect(parseFailure('slots.claim:NOPE')).toBeNull();
  expect(parseFailure('slots.claim')).toBeNull();
  expect(parseFailure('hold:HOLD_NOT_ALLOWED:1:OUTSIDE_WINDOW')).toMatchObject({
    reason: 'OUTSIDE_WINDOW',
  });
  expect(make({ failures: ['hours.mine:SESSION_EXPIRED', 'bad'] })).toBeDefined();
});
