import { expect, it } from 'vitest';
import { coverage, hoursExport, orgUnitTotals, overCapList, unwrapRead } from './index';
import { ORG, UNIT_PATH, admin, codeOf, ctxOf, orgAdmin } from './testing.fakes';
import { RANGE, WEEK, setup } from './testing.reports.seed';
import { must } from './testing.must';

it('[R-HRS-017] the hours report gives this unit\u2019s minutes per worker and logs a disclosure', async () => {
  const { w, hours } = setup();
  const r = unwrapRead(
    await w.run((s) => hoursExport(admin(), { unitPath: UNIT_PATH, weekKey: WEEK }, s, hours)),
  );
  expect(r.totalsLabel).toBe('in Computer Science only');
  expect(r.rows.map((x) => [x.personId, x.displayName, x.allocatedMinutes, x.workMinutes])).toEqual(
    [
      ['w1', 'Avery Quinn', 600, 400],
      ['w2', 'Blake Reed', 600, 100],
    ],
  );
  const e = must(w.audit()[0]);
  expect(e).toMatchObject({
    action: 'read',
    purpose: 'review',
    recipientKind: 'school_official',
    subjectIds: ['w1', 'w2'],
    categories: ['hours'],
  });
  const paged = unwrapRead(
    await w.run((s) =>
      hoursExport(admin(), { unitPath: UNIT_PATH, weekKey: WEEK, limit: 1 }, s, hours),
    ),
  );
  expect(paged.next).toBe('w1');
  const rest = unwrapRead(
    await w.run((s) =>
      hoursExport(admin(), { unitPath: UNIT_PATH, weekKey: WEEK, afterId: 'w1' }, s, hours),
    ),
  );
  expect(rest.rows.map((x) => x.personId)).toEqual(['w2']);
});

it('[R-HRS-035] the over-cap list names workers over the limit across units, with this unit\u2019s minutes only', async () => {
  const { w, hours } = setup();
  const r = unwrapRead(
    await w.run((s) => overCapList(admin(), { unitPath: UNIT_PATH, weekKey: WEEK }, s, hours)),
  );
  expect(r.rows.map((x) => x.personId)).toEqual(['w1']);
  expect(JSON.stringify(r)).not.toMatch(/u2|Chemistry|300|1300/);
});

it('[R-RPT-014] an organization admin, a host and a worker get no per-person rows, and the refusal is logged', async () => {
  const { w, deps, hours } = setup();
  for (const ctx of [orgAdmin(), ctxOf('h1', 'host'), ctxOf('w1', 'worker')]) {
    const h = await w.run((s) =>
      hoursExport(ctx, { unitPath: UNIT_PATH, weekKey: WEEK }, s, hours),
    );
    const o = await w.run((s) =>
      overCapList(ctx, { unitPath: UNIT_PATH, weekKey: WEEK }, s, hours),
    );
    const c = await w.run((s) => coverage(ctx, { unitPath: UNIT_PATH, ...RANGE }, s, deps));
    expect([h.ok, o.ok, c.ok]).toEqual([false, false, false]);
  }
  expect(w.audit().map((e) => e['action'])).toEqual(Array(9).fill('read.denied'));
  expect(w.audit().some((e) => e['subjectIds'] !== undefined)).toBe(false);
});

it('[R-RPT-014] an organization admin gets unit totals (head counts and minutes), never a person row', async () => {
  const { w, deps } = setup();
  const r = unwrapRead(
    await w.run((s) => orgUnitTotals(orgAdmin(), { orgPath: `orgs/${ORG}`, ...RANGE }, s, deps)),
  );
  expect(
    r.map((u) => [u.unitId, u.name, u.workers, u.events, u.slots, u.scheduledMinutes]),
  ).toEqual([
    ['u1', 'Computer Science', 2, 2, 3, 450],
    ['u2', 'Chemistry', 1, 0, 0, 0],
  ]);
  expect(JSON.stringify(r)).not.toMatch(/w1|Avery/);
  const refused = await w.run((s) =>
    orgUnitTotals(admin(), { orgPath: `orgs/${ORG}`, ...RANGE }, s, deps),
  );
  expect(refused.ok).toBe(false);
});

it('refuses bad requests: unknown fields, bad limits, bad ranges, missing week', async () => {
  const { w, deps, hours } = setup();
  const bad = [
    { unitPath: UNIT_PATH, ...RANGE, limit: 0 },
    { unitPath: UNIT_PATH, ...RANGE, extra: 1 },
    { unitPath: UNIT_PATH, from: RANGE.to, to: RANGE.from },
    { unitPath: UNIT_PATH, from: 'x', to: 'y' },
    { unitPath: UNIT_PATH, ...RANGE, afterId: '../x' },
    null,
  ];
  for (const b of bad)
    expect(await codeOf(w.run((s) => coverage(admin(), b, s, deps)))).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((s) => coverage(admin(), { unitPath: UNIT_PATH }, s, deps)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(w.run((s) => hoursExport(admin(), { unitPath: UNIT_PATH }, s, hours)))).toBe(
    'INVALID_INPUT',
  );
  expect(
    await codeOf(w.run((s) => orgUnitTotals(orgAdmin(), { orgPath: 'orgs/o1' }, s, deps))),
  ).toBe('INVALID_INPUT');
});
