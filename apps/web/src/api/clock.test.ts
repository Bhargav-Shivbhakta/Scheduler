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
    const h = (v: string | null) => ({ get: () => v });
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
