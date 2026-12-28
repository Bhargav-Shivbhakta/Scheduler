import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { addDays, weekKeyFor, zonedToUtc } from '../rules';
import { forecast, summaryPeriods, unwrapRead } from './index';
import { COPY, UNIT_PATH, admin, makeWorld, storeLister } from './testing.fakes';

const ROOT = join(__dirname, '..', '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'dist', 'coverage', '.git'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const sources = (dir: string) =>
  walk(join(ROOT, dir)).filter((p) => !/\.test\.ts$|\.fakes\.ts$/.test(p));
const code = (file: string) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
    .join('\n');
const TZ = 'America/Los_Angeles';

it('[R-RPT-002] a week that crosses a month end is two summary parts but one ledger week', async () => {
  const week = summaryPeriods(
    { timeZone: TZ, workweekStartDay: 1 },
    { fromMs: zonedToUtc('2027-03-29', 0, TZ), toMs: zonedToUtc('2027-04-05', 0, TZ) },
  );
  expect(week).toHaveLength(2);
  const keys = new Set(
    Array.from({ length: 7 }, (_, i) =>
      weekKeyFor(zonedToUtc(addDays('2027-03-29', i), 12 * 60, TZ), TZ, 1),
    ),
  );
  expect([...keys]).toEqual(['2027-W13']);
  const w = makeWorld();
  for (const [id, at] of [
    ['e1', '2027-03-30T17:00:00.000Z'],
    ['e2', '2027-04-02T17:00:00.000Z'],
  ])
    w.store.seed(`${UNIT_PATH}/events/${id}`, {
      startsAt: at,
      requiredSlots: 2,
      creditMinutes: 150,
      status: 'scheduled',
    });
  const range = { from: '2027-03-29T07:00:00.000Z', to: '2027-04-05T07:00:00.000Z' };
  const f = unwrapRead(
    await w.run((s) =>
      forecast(admin(), { unitPath: UNIT_PATH, ...range }, s, {
        events: storeLister(w.store),
        notice: COPY.notice,
      }),
    ),
  );
  expect(f.rows).toEqual([
    expect.objectContaining({ weekKey: '2027-W13', events: 2, slots: 4, slotMinutes: 600 }),
  ]);
});

it('[R-RPT-002] no Hours, Rules or Booking code calls the period split', () => {
  for (const dir of ['engines/hours', 'engines/rules', 'engines/booking']) {
    for (const file of sources(dir))
      expect(code(file), file).not.toMatch(/summaryPeriods|periodPart|partReadyAt|reporting/);
  }
});

it('[R-RPT-012] no other engine and no other function reads or imports Reporting', () => {
  const others = [
    ...sources('engines').filter((p) => !p.includes('/engines/reporting/')),
    ...sources('apps/functions/src').filter(
      (p) =>
        !/\/reports-|\/index\.ts$|\/attendance-summary-(source|facts)\.ts$|\/api-errors\.ts$/.test(
          p,
        ),
    ),
    ...sources('packs').filter((p) => !p.includes('/reporting')),
  ];
  for (const file of others)
    expect(code(file), file).not.toMatch(/engine-reporting|\.\.\/reporting|\/reporting'/);
});

it('[R-RPT-012] the engine feeds nothing back: it writes no document but audit entries and events', () => {
  for (const file of sources('engines/reporting')) {
    expect(code(file), file).not.toMatch(/\b[a-zA-Z]*[tT]x\.(set|delete)\(/);
    expect(code(file), file).not.toMatch(
      /mismatch|punch|\bcompare\b|comparison|\bscore\b|\brank|eligib/i,
    );
  }
});

it('[R-RPT-012] the summary is never stored: a read changes nothing but the audit log', async () => {
  const w = makeWorld();
  const before = [...w.store.docs.keys()].filter((p) => !p.includes('/audit/')).sort();
  const { fakeSource, fact } = await import('./testing.fakes');
  const source = fakeSource({ [UNIT_PATH]: [fact({ startsAt: Date.UTC(2027, 3, 1, 17) })] });
  const { weeklySummary } = await import('./index');
  await w.run((s) =>
    weeklySummary(admin(), { unitPath: UNIT_PATH, weekKey: '2027-W13', monthKey: '2027-04' }, s, {
      source,
      copy: COPY,
    }),
  );
  expect([...w.store.docs.keys()].filter((p) => !p.includes('/audit/')).sort()).toEqual(before);
  expect(w.audit()).toHaveLength(1);
});

it('[R-RPT-012] the summary adapter reads booking and check-in records only through the engines\u2019 own read functions', () => {
  const adapter = code(join(ROOT, 'apps/functions/src/attendance-summary-source.ts'));
  expect(adapter).toMatch(/readEventCheckins/);
  expect(adapter).toMatch(/readOwnCheckin/);
  expect(adapter).toMatch(/readOwnShifts/);
  expect(adapter).not.toMatch(/listPage|\/booking|\/checkins|private\/assignment|\.list\(/);
  expect(code(join(ROOT, 'apps/functions/src/attendance-summary-facts.ts'))).not.toMatch(
    /tx\.(get|list)/,
  );
});
