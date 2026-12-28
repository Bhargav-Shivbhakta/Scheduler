import { expect, it } from 'vitest';
import { weekKeyFor } from '../rules';
import { addWork } from './work';
import { PERSON, PID, START, codeOf, ledgerAt, makeWorld, slotOf } from './testing.fakes';

const add = (w: ReturnType<typeof makeWorld>, n = 1, minutes = 120, at = START) =>
  w.run((tx, deps) => addWork(tx, PERSON, slotOf(n), 'u1', at, minutes, deps));

it('[R-HRS-045] throws when the organization has no time zone, an invalid one, no policy or no record', async () => {
  const cases: [string, object | undefined][] = [
    ['public/profile', { name: 'x' }],
    ['public/profile', { timezone: 'Mars/Base' }],
    ['public/profile', { timezone: 42 }],
    ['policy/current', undefined],
    ['', undefined],
  ];
  for (const [path, doc] of cases) {
    const w = makeWorld();
    const full = path === '' ? 'orgs/orgA' : `orgs/orgA/${path}`;
    if (doc === undefined) w.store.docs.delete(full);
    else w.store.seed(full, doc);
    expect(await codeOf(add(w))).toBe('INVALID_INPUT');
    expect(w.store.paths('orgs/orgA/people/pw1/ledgers')).toEqual([]);
  }
});

it('throws on an invalid stored hour policy or ceiling', async () => {
  const w = makeWorld();
  w.store.seed('orgs/orgA/policy/current', {
    softWeeklyMinutes: 1500,
    hardWorkWeeklyMinutes: 1200,
  });
  expect(await codeOf(add(w))).toBe('INVALID_INPUT');
  w.store.seed('orgs/orgA', { hourCeilingMinutes: 2000 });
  expect(await codeOf(add(w))).toBe('OK');
});

it('[R-HRS-041] keys the ledger by the same workweekStartDay week as the claim caps', async () => {
  const tuesday = Date.UTC(2027, 2, 9, 17, 0);
  const policy = (workweekStartDay: number) => ({
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay,
  });
  const keys: Record<number, string[]> = {};
  for (const startDay of [1, 3, 7]) {
    const w = makeWorld();
    w.store.seed('orgs/orgA/policy/current', policy(startDay));
    keys[startDay] = [];
    for (const at of [tuesday, START]) {
      const { weekKey } = await add(w, keys[startDay].length + 1, 60, at);
      expect(weekKey).toBe(weekKeyFor(at, 'America/Los_Angeles', startDay));
      expect(w.store.at(ledgerAt(PID, weekKey))).toBeDefined();
      keys[startDay].push(weekKey);
    }
  }
  // Tuesday and Wednesday share a week when it starts on Monday, and split when it starts on Wednesday.
  expect(keys[1]?.[0]).toBe(keys[1]?.[1]);
  expect(keys[3]?.[0]).not.toBe(keys[3]?.[1]);
});

it('[R-HRS-041] uses the organization time zone, not UTC, for the week boundary', async () => {
  // Mon 2027-03-08 03:00 UTC is still Sunday 19:00 in Los Angeles: the previous week.
  const sundayLocal = Date.UTC(2027, 2, 8, 3, 0);
  const w = makeWorld();
  expect((await add(w, 1, 60, sundayLocal)).weekKey).toBe('2027-W09');
});
