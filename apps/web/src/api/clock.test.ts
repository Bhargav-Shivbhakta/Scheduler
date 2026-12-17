import { describe, expect, it } from 'vitest';
import { createClock, serverTimeOf } from './clock';
import { openForCheckIn } from '../screens/checkin-model';
import type { MySlot } from './types';

const START = Date.parse('2026-12-18T18:00:00Z');
const slot = {
  state: 'assigned',
  startsAt: new Date(START).toISOString(),
  endsAt: new Date(START + 7_200_000).toISOString(),
} as MySlot;

describe('R-UX-052: the device clock is corrected against the server', () => {
  it('[R-UX-052] a device 5 minutes fast does not open check-in early', () => {
    // 31 minutes before the start by the server; the device says 26.
    const server = START - 31 * 60_000;
    const clock = createClock(() => server + 5 * 60_000);
    expect(openForCheckIn([slot], clock.now())).toHaveLength(1); // uncorrected: wrongly open
    clock.sync(server);
    expect(clock.skew()).toBe(-5 * 60_000);
    expect(clock.now()).toBe(server);
    expect(openForCheckIn([slot], clock.now())).toHaveLength(0);
  });

  it('[R-UX-052] a device 5 minutes slow still opens check-in on time', () => {
    const server = START - 29 * 60_000;
    const clock = createClock(() => server - 5 * 60_000);
    expect(openForCheckIn([slot], clock.now())).toHaveLength(0);
    clock.sync(server);
    expect(openForCheckIn([slot], clock.now())).toHaveLength(1);
  });

  it('[R-UX-052] the correction keeps up as the device clock moves', () => {
    let device = 1_000_000;
    const clock = createClock(() => device);
    clock.sync(1_300_000);
    device += 60_000;
    expect(clock.now()).toBe(1_360_000);
  });

  it('[R-UX-052] reads the server time from the Date header and ignores a bad one', () => {
    const h = (v: string | null) => ({ get: (k: string) => (k === 'Date' ? v : null) });
    expect(serverTimeOf(h('Fri, 18 Dec 2026 17:00:00 GMT'))).toBe(
      Date.parse('2026-12-18T17:00:00Z'),
    );
    expect(serverTimeOf(h(null))).toBeUndefined();
    expect(serverTimeOf(h('soon'))).toBeUndefined();
    const clock = createClock(() => 5);
    clock.sync(Number.NaN);
    expect(clock.skew()).toBe(0);
  });
});

describe('R-UX-052: which answers may set the clock', () => {
  const headers = (init: Record<string, string>) => new Headers(init);

  it('[R-UX-052] a cross-origin answer without the exposed Date header changes nothing', () => {
    // A browser hides Date from a cross-origin page unless the server exposes it: it reads as missing.
    const res = new Response('{}', { headers: headers({ 'Content-Type': 'application/json' }) });
    expect(serverTimeOf(res.headers)).toBeUndefined();
    const clock = createClock(() => 1_000_000);
    const seen = serverTimeOf(res.headers);
    if (seen !== undefined) clock.sync(seen);
    expect(clock.skew()).toBe(0);
  });

  it('[R-UX-052] an answer with an Age above 0 is ignored; Age 0 is read', () => {
    const date = 'Fri, 18 Dec 2026 17:00:00 GMT';
    expect(serverTimeOf(headers({ Date: date, Age: '30' }))).toBeUndefined();
    expect(serverTimeOf(headers({ Date: date, Age: 'x' }))).toBeUndefined();
    expect(serverTimeOf(headers({ Date: date, Age: '0' }))).toBe(
      Date.parse('2026-12-18T17:00:00Z'),
    );
  });

  it('[R-UX-052] a gap over 10 minutes is dropped and logged once, not applied', () => {
    const logged: string[] = [];
    const clock = createClock(
      () => 1_000_000,
      (m) => logged.push(m),
    );
    clock.sync(1_000_000 + 9 * 60_000);
    expect(clock.skew()).toBe(9 * 60_000);
    clock.sync(1_000_000 + 11 * 60_000);
    clock.sync(1_000_000 - 3 * 3_600_000);
    expect(clock.skew()).toBe(9 * 60_000);
    expect(logged).toHaveLength(1);
  });

  it('[R-UX-052] a missing Date header changes nothing', () => {
    expect(serverTimeOf(headers({}))).toBeUndefined();
  });
});
