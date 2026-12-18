import { expect, it } from 'vitest';
import type { HostEvent } from '../../api/types';
import { groupEvents, isPinned, leftText, minutesLeft, phaseOf } from './window-model';

const MIN = 60_000;
const START = Date.parse('2026-12-16T18:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

function ev(
  over: Partial<HostEvent> = {},
  state: HostEvent['checkin']['state'] = 'open',
): HostEvent {
  return {
    eventPath: 'orgs/o1/units/u1/events/h1',
    offeringPath: 'x',
    title: 'Midterm 1, CS 150',
    courseCode: 'CS 150',
    kind: 'midterm',
    startsAt: iso(START),
    endsAt: iso(START + 120 * MIN),
    unit: { id: 'u1', name: 'Computer Science' },
    locations: [],
    inPerson: true,
    extraIsas: 0,
    state: 'checkin_open',
    canEdit: false,
    version: 1,
    filled: 3,
    needed: 3,
    checkin: {
      opensAt: iso(START - 15 * MIN),
      closesAt: iso(START + 10 * MIN),
      extended: false,
      state,
      confirmBy: iso(START + 24 * 60 * MIN + 120 * MIN),
    },
    ...over,
  };
}

it('[R-UX-060] the card pins itself at start − 15 min and unpins at the close', () => {
  const e = ev();
  expect(phaseOf(e, START - 15 * MIN - 1)).toBe('before');
  expect(phaseOf(e, START - 15 * MIN)).toBe('open');
  expect(phaseOf(e, START + 10 * MIN - 1)).toBe('open');
  expect(phaseOf(e, START + 10 * MIN)).toBe('closed');
  expect(isPinned(e, START - 16 * MIN)).toBe(false);
  expect(isPinned(e, START - 15 * MIN)).toBe(true);
});

it('[R-UX-060] "not run" stays pinned until the 24-hour deadline; a closed window until the exam ends', () => {
  const notRun = ev({}, 'not_run');
  expect(isPinned(notRun, START + 11 * MIN)).toBe(true);
  expect(isPinned(notRun, START + 24 * 60 * MIN + 120 * MIN)).toBe(false);
  const closed = ev({}, 'closed');
  expect(isPinned(closed, START + 11 * MIN)).toBe(true);
  expect(isPinned(closed, START + 120 * MIN)).toBe(false);
  expect(isPinned(ev({ state: 'cancelled' }), START)).toBe(false);
});

it('[R-UX-060] minutes left round up, so the last minute reads 1 min left and 0 only at the close', () => {
  const closes = iso(START + 10 * MIN);
  expect(minutesLeft(closes, START)).toBe(10);
  expect(minutesLeft(closes, START + 9 * MIN + 1)).toBe(1);
  expect(leftText(closes, START + 9 * MIN + 1)).toBe('1 min left');
  expect(minutesLeft(closes, START + 10 * MIN)).toBe(0);
  expect(minutesLeft(closes, START + 11 * MIN)).toBe(0);
});

it('[R-UX-076] a device clock 5 minutes fast opens nothing early: the corrected time decides', () => {
  const e = ev();
  const skew = 5 * MIN;
  const deviceNow = START - 20 * MIN + skew;
  expect(phaseOf(e, deviceNow)).toBe('open');
  expect(phaseOf(e, deviceNow - skew)).toBe('before');
});

it('[R-UX-076] the extended window closes later; an exam shorter than the window closes at its end', () => {
  const extended = ev({
    checkin: { ...ev().checkin, closesAt: iso(START + 20 * MIN), extended: true },
  });
  expect(phaseOf(extended, START + 15 * MIN)).toBe('open');
  const short = ev({
    endsAt: iso(START + 8 * MIN),
    checkin: { ...ev().checkin, closesAt: iso(START + 8 * MIN) },
  });
  expect(phaseOf(short, START + 8 * MIN)).toBe('closed');
});

it('[R-UX-076] Today and Next 7 days: an exam across midnight stays on its start day', () => {
  const day = (ms: number) => new Date(ms - 8 * 3_600_000).toISOString().slice(0, 10);
  const same = (a: number, b: number) => day(a) === day(b);
  const late = ev({
    eventPath: 'a',
    startsAt: iso(START + 5 * 3_600_000),
    endsAt: iso(START + 9 * 3_600_000),
  });
  const next = ev({
    eventPath: 'b',
    startsAt: iso(START + 3 * 86_400_000),
    endsAt: iso(START + 3 * 86_400_000 + 3_600_000),
  });
  const far = ev({
    eventPath: 'c',
    startsAt: iso(START + 9 * 86_400_000),
    endsAt: iso(START + 9 * 86_400_000 + 3_600_000),
  });
  const g = groupEvents([late, next, far], START, same);
  expect(g.today.map((e) => e.eventPath)).toEqual(['a']);
  expect(g.next7.map((e) => e.eventPath)).toEqual(['b']);
});
