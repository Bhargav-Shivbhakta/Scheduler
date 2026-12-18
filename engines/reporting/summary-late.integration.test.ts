import { expect, it } from 'vitest';
import { mySummary, unwrapRead, weeklySummary, weeklySummaryCsv } from './index';
import { COPY, UNIT_PATH, admin, ctxOf, fact, fakeSource, makeWorld } from './testing.fakes';
import { IN, at } from './testing.summary';

const MIN = 60_000;
const lateFact = (over = {}) =>
  fact({ startsAt: at(1), endsAt: at(1, 19), lateAt: at(1) + 4 * MIN, ...over });
const deps = (facts: ReturnType<typeof fact>[]) => ({
  source: fakeSource({ [UNIT_PATH]: facts }),
  copy: COPY,
});
const read = async (facts: ReturnType<typeof fact>[]) =>
  unwrapRead(await makeWorld().run((s) => weeklySummary(admin(), IN, s, deps(facts))));

it('[R-API-047] a unit admin’s weekly summary row carries lateAt as plain clock-time text, only for a late fact', async () => {
  const s = await read([lateFact(), fact({ eventId: 'e2', slotPath: 's2', startsAt: at(2) })]);
  const rows = s.people.flatMap((p) => p.rows);
  expect(rows[0]?.lateAt).toBe('10:04');
  expect(typeof rows[0]?.lateAt).toBe('string');
  expect(rows[1]).not.toHaveProperty('lateAt');
});

it('[R-API-047] lateAt changes no count and no status: minutes and subtotals equal the same row without it', async () => {
  const withLate = await read([lateFact()]);
  const without = await read([lateFact({ lateAt: null })]);
  const [a, b] = [withLate.people[0], without.people[0]];
  expect(a?.part).toEqual(b?.part);
  expect(a?.month).toEqual(b?.month);
  expect(a?.rows[0]?.minutes).toBe(b?.rows[0]?.minutes);
  expect(a?.rows[0]?.statusLabel).toBe(b?.rows[0]?.statusLabel);
});

it('[R-API-047] the CSV export has no lateness field or text, with a late fact in the unit', async () => {
  const w = makeWorld();
  const file = unwrapRead(
    await w.run((s) =>
      weeklySummaryCsv(admin(), { ...IN, acknowledged: true }, s, {
        ...deps([lateFact()]),
        fileId: 'f1',
      }),
    ),
  );
  expect(file.text).not.toMatch(/after the event started|10:04|late/i);
});

it('[R-API-047] the worker’s own summary never shows lateAt, and a host or another unit’s admin is refused', async () => {
  const source = fakeSource({ [UNIT_PATH]: [lateFact()] });
  const own = unwrapRead(
    await makeWorld().run((s) => mySummary(ctxOf('w1', 'worker'), IN, s, { source, copy: COPY })),
  );
  expect(JSON.stringify(own)).not.toMatch(/lateAt|after the event started/);
  for (const ctx of [ctxOf('h1', 'host'), ctxOf('a2', 'unit_admin', 'u2')]) {
    const r = await makeWorld().run((s) => weeklySummary(ctx, IN, s, { source, copy: COPY }));
    expect(r.ok).toBe(false);
  }
});
