import { expect, it } from 'vitest';
import { cleanQuiet, inWindow, localMinute, parseClock, pushHoldUntil, windowEnd } from './quiet';
import { TEMPLATES } from './templates';
import { DEFAULT_QUIET } from './types';

const TZ = 'America/Los_Angeles';
/** 2027-03-09 06:00 UTC = 22:00 Mar 8 Pacific (PST, UTC-8). */
const at = (h: number, m = 0) => new Date(Date.UTC(2027, 2, 9, h, m));
const input = (over: object) => ({
  template: TEMPLATES.slots_open,
  personal: null,
  org: DEFAULT_QUIET,
  timeZone: TZ,
  now: at(6),
  startsAt: null,
  ...over,
});

it('reads the local minute in the organization time zone', () => {
  expect(localMinute(at(6), TZ)).toBe(22 * 60);
  expect(localMinute(at(15, 30), TZ)).toBe(7 * 60 + 30);
  expect(localMinute(at(8), 'Asia/Kolkata')).toBe(13 * 60 + 30);
});

it('refuses an unknown time zone', () => {
  expect(() => localMinute(at(6), 'Mars/Base')).toThrow('time zone');
});

it('parses clock times and refuses bad ones', () => {
  expect(parseClock('07:05', 'x')).toBe(425);
  for (const bad of ['7:00', '24:00', '12:60', 5, null, undefined])
    expect(() => parseClock(bad, 'x')).toThrow('must look like');
});

it('needs a start and an end that differ', () => {
  expect(cleanQuiet({ start: '22:00', end: '07:00' })).toEqual({
    startMinute: 1320,
    endMinute: 420,
  });
  expect(() => cleanQuiet({ start: '08:00', end: '08:00' })).toThrow('later end');
  expect(() => cleanQuiet(null)).toThrow('quiet-hours start');
});

it('has an inclusive start and an exclusive end, across midnight or not', () => {
  const night = { startMinute: 1320, endMinute: 420 };
  expect([1319, 1320, 0, 419, 420].map((m) => inWindow(m, night))).toEqual([
    false,
    true,
    true,
    true,
    false,
  ]);
  const day = { startMinute: 600, endMinute: 660 };
  expect([599, 600, 659, 660].map((m) => inWindow(m, day))).toEqual([false, true, true, false]);
});

it('ends the window at the end minute, dropping seconds', () => {
  const now = new Date(Date.UTC(2027, 2, 9, 6, 0, 42));
  expect(windowEnd(now, TZ, DEFAULT_QUIET).toISOString()).toBe('2027-03-09T15:00:00.000Z');
  expect(windowEnd(at(14, 59), TZ, DEFAULT_QUIET).toISOString()).toBe('2027-03-09T15:00:00.000Z');
});

it('[R-NOT-022] holds a competitive alert to the organization window and ignores personal hours', () => {
  const own = { startMinute: 0, endMinute: 1 };
  expect(pushHoldUntil(input({ personal: own }))?.toISOString()).toBe('2027-03-09T15:00:00.000Z');
  expect(
    pushHoldUntil(input({ now: at(16), personal: { startMinute: 0, endMinute: 1439 } })),
  ).toBeNull();
});

it('sends a competitive alert at once when the shift starts within 24 hours', () => {
  const now = at(6);
  const soon = (h: number) => new Date(now.getTime() + h * 3_600_000);
  expect(pushHoldUntil(input({ startsAt: soon(24) }))).toBeNull();
  expect(pushHoldUntil(input({ startsAt: soon(24.01) }))).not.toBeNull();
});

it('holds other push by the personal hours only', () => {
  const t = { template: TEMPLATES.slot_claimed };
  expect(pushHoldUntil(input({ ...t }))).toBeNull();
  const own = { startMinute: 1320, endMinute: 420 };
  expect(pushHoldUntil(input({ ...t, personal: own }))?.toISOString()).toBe(
    '2027-03-09T15:00:00.000Z',
  );
});

it('holds a required notice only while the shift is over 12 hours away', () => {
  const own = { startMinute: 1320, endMinute: 420 };
  const t = { template: TEMPLATES.shift_changed, personal: own };
  const soon = (h: number) => new Date(at(6).getTime() + h * 3_600_000);
  expect(pushHoldUntil(input({ ...t, startsAt: soon(12) }))).toBeNull();
  expect(pushHoldUntil(input({ ...t, startsAt: soon(12.01) }))).not.toBeNull();
  expect(pushHoldUntil(input({ ...t, startsAt: null }))).toBeNull();
});
