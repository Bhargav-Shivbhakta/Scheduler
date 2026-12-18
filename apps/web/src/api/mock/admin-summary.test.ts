import { expect, it } from 'vitest';
import { as, code, U1, U2 } from './admin-test-kit';

const WEEK = { unitPath: U1, weekKey: '2026-W51', monthKey: '2026-12' };

it('[R-UX-087] a summary has 55 people, a Not final banner before it is ready, and a disclosure', async () => {
  const s = as('coordinator');
  const out = (await s.call('reports.weeklySummary', WEEK)) as {
    people: unknown[];
    banner: string | null;
    unitId: string;
  };
  expect(out.people).toHaveLength(55);
  expect(out.banner).toMatch(/^Not final\. This summary is ready on /);
  expect(out.unitId).toBe('u1');
  expect(s.state.admin.disclosures).toContain('reports.weeklySummary:u1');
});

it('[R-UX-087] an earlier week is ready, so it has no banner; a week with no shifts has no rows', async () => {
  const s = as('coordinator');
  const none = (await s.call('reports.weeklySummary', {
    ...WEEK,
    weekKey: '2026-W40',
    monthKey: '2026-10',
  })) as {
    people: unknown[];
    banner: string | null;
  };
  expect(none.people).toEqual([]);
  expect(none.banner).toBeNull();
});

it('[R-UX-087] a week that crosses a month end has a part for each month', async () => {
  const s = as('coordinator');
  const a = (await s.call('reports.weeklySummary', {
    ...WEEK,
    weekKey: '2026-W53',
    monthKey: '2026-12',
  })) as { startDate: string; endDate: string };
  const b = (await s.call('reports.weeklySummary', {
    ...WEEK,
    weekKey: '2026-W53',
    monthKey: '2027-01',
  })) as { startDate: string; endDate: string };
  expect([a.startDate, a.endDate]).toEqual(['2026-12-28', '2026-12-31']);
  expect([b.startDate, b.endDate]).toEqual(['2027-01-01', '2027-01-03']);
});

it('[R-UX-081] a summary of another unit, or a week that does not exist, is refused', async () => {
  const s = as('coordinator');
  expect(await code(s.call('reports.weeklySummary', { ...WEEK, unitPath: U2 }))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await code(s.call('reports.weeklySummary', { ...WEEK, weekKey: '2027-W53' }))).toBe(
    'INVALID_INPUT',
  );
});

it("[R-UX-098] only a check-in by the ISA's own code carries a late time", async () => {
  const s = as('coordinator');
  const out = (await s.call('reports.weeklySummary', WEEK)) as {
    people: { rows: { lateAt?: string; method: string | null }[] }[];
  };
  const late = out.people.flatMap((p) => p.rows).filter((r) => r.lateAt !== undefined);
  expect(late.length).toBe(2);
  for (const r of late) expect(r.method).toBe('Check-in code');
});

it('[R-UX-099] a CSV needs the acknowledgement, is audited, lasts 15 minutes and is limited to 20 an hour', async () => {
  const s = as('coordinator');
  expect(
    await code(s.call('reports.weeklySummaryCsv', { ...WEEK, acknowledged: false as never })),
  ).toBe('NOT_ACKNOWLEDGED');
  const ok = (await s.call('reports.weeklySummaryCsv', { ...WEEK, acknowledged: true })) as {
    expiresAt: string;
  };
  expect(Date.parse(ok.expiresAt) - Date.parse('2026-12-16T18:00:00Z')).toBe(15 * 60_000);
  expect(
    s.state.admin.disclosures.filter((d) => d.startsWith('reports.weeklySummaryCsv')).length,
  ).toBe(2);
  for (let i = 1; i < 20; i += 1)
    await s.call('reports.weeklySummaryCsv', { ...WEEK, acknowledged: true });
  expect(await code(s.call('reports.weeklySummaryCsv', { ...WEEK, acknowledged: true }))).toBe(
    'RATE_LIMITED',
  );
});

it('[R-UX-087] a part with no rows has no CSV', async () => {
  const s = as('coordinator');
  const empty = { ...WEEK, weekKey: '2026-W40', monthKey: '2026-10', acknowledged: true as const };
  expect(await code(s.call('reports.weeklySummaryCsv', empty))).toBe('INVALID_INPUT');
});

it('[R-UX-096] the organization admin gets totals per department and never a person', async () => {
  const s = as('orgadmin');
  const out = (await s.call('reports.hours', {
    orgPath: 'orgs/o1',
    from: '2026-12-01T00:00:00Z',
    to: '2026-12-16T00:00:00Z',
  })) as { rows: Record<string, unknown>[] };
  expect(out.rows.length).toBe(3);
  for (const r of out.rows)
    expect(Object.keys(r).sort()).toEqual([
      'events',
      'name',
      'scheduledMinutes',
      'slots',
      'unitId',
      'workers',
    ]);
  expect(
    await code(
      as('coordinator').call('reports.hours', {
        orgPath: 'orgs/o1',
        from: '2026-12-01T00:00:00Z',
        to: '2026-12-16T00:00:00Z',
      }),
    ),
  ).toBe('NOT_AUTHORIZED');
});

it('[R-UX-096] a period with no proctoring has no rows', async () => {
  const s = as('orgadmin');
  const out = (await s.call('reports.hours', {
    orgPath: 'orgs/o1',
    from: '2020-01-01T00:00:00Z',
    to: '2020-01-31T00:00:00Z',
  })) as { rows: unknown[] };
  expect(out.rows).toEqual([]);
});

it('[R-UX-092] the CSV is refused in a trial org on the server', async () => {
  const s = as('coordinator', 'trial');
  expect(await code(s.call('reports.weeklySummaryCsv', { ...WEEK, acknowledged: true }))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(s.state.admin.audit).toContain('refused:reports.weeklySummaryCsv');
});
