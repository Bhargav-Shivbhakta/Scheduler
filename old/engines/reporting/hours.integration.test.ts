import { expect, it } from 'vitest';
import {
  coverage,
  hoursExport,
  orgUnitTotals,
  overCapList,
  publishExport,
  unwrapRead,
} from './index';
import { FakeBucket } from './testing.bucket.fakes';
import { COPY, NOW, ORG, UNIT_PATH, admin, codeOf, ctxOf, orgAdmin } from './testing.fakes';
import { fakeRequests } from './testing.over-cap.fakes';
import { RANGE, WEEK, setup } from './testing.reports.seed';
import { must } from './testing.must';

const ACK = { unitPath: UNIT_PATH, weekKey: WEEK, acknowledged: true };

it('[R-HRS-017] the hours report is a CSV of this unit\u2019s minutes per worker, with the notice, and logs a disclosure', async () => {
  const { w, hours } = setup();
  const file = unwrapRead(await w.run((s) => hoursExport(admin(), ACK, s, hours)));
  const lines = file.text.trim().split('\r\n');
  expect(lines[0]).toBe(COPY.notice);
  expect(lines[1]).toBe('in Computer Science only');
  expect(lines.slice(2)).toEqual([
    'Name,Allocated minutes,Scheduled work minutes',
    'Avery Quinn,600,400',
    'Blake Reed,600,100',
  ]);
  expect(file.fileName).toBe('summary-hours-u1-2027-W14.csv');
  expect(file.objectName).toBe('exports/o1/u1/f1.csv');
  expect(file.text).not.toMatch(/Chemistry|300|1300/);
  expect(must(w.audit()[0])).toMatchObject({
    action: 'read',
    purpose: 'review',
    recipientKind: 'school_official',
    subjectIds: ['w1', 'w2'],
    categories: ['hours'],
  });
});

it('[R-HRS-017] needs the handling confirmation, neutralises a formula name, and is stored like every other export', async () => {
  const { w, hours } = setup();
  const noAck = { unitPath: UNIT_PATH, weekKey: WEEK };
  expect(await codeOf(w.run((s) => hoursExport(admin(), noAck, s, hours)))).toBe('INVALID_INPUT');
  const bad = { ...hours, fileId: '../x' };
  expect(await codeOf(w.run((s) => hoursExport(admin(), ACK, s, bad)))).toBe('INVALID_INPUT');
  w.store.seed(`orgs/${ORG}/people/w1`, { displayName: '=SUM(A1)', status: 'active' });
  const file = unwrapRead(await w.run((s) => hoursExport(admin(), ACK, s, hours)));
  expect(file.text).toContain("'=SUM(A1),600,400");
  const bucket = new FakeBucket();
  const link = await publishExport(file, bucket, () => new Date(NOW));
  expect(Date.parse(link.expiresAt) - NOW).toBe(15 * 60_000);
  expect(bucket.objects.get('exports/o1/u1/f1.csv')?.text).toBe(file.text);
});

it('[R-RPT-014] an organization admin, a host and a worker get no per-person rows, and the refusal is logged', async () => {
  const { w, deps, hours } = setup();
  for (const ctx of [orgAdmin(), ctxOf('h1', 'host'), ctxOf('w1', 'worker')]) {
    const h = await w.run((s) => hoursExport(ctx, ACK, s, hours));
    const o = await w.run((s) =>
      overCapList(ctx, { unitPath: UNIT_PATH }, s, { ...deps, source: fakeRequests({}) }),
    );
    const c = await w.run((s) => coverage(ctx, { unitPath: UNIT_PATH, ...RANGE }, s, deps));
    expect([h.ok, o.ok, c.ok]).toEqual([false, false, false]);
  }
  expect(w.audit().map((e) => e['action'])).toEqual(Array(9).fill('read.denied'));
  expect(w.audit().some((e) => e['subjectIds'] !== undefined)).toBe(false);
});

it('[R-RPT-014] an organization admin gets unit totals (head counts and minutes) with the notice, never a person row', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(
    await w.run((s) => orgUnitTotals(orgAdmin(), { orgPath: `orgs/${ORG}`, ...RANGE }, s, deps)),
  );
  expect(page.notice).toBe(COPY.notice);
  expect(
    page.rows.map((u) => [u.unitId, u.name, u.workers, u.events, u.slots, u.scheduledMinutes]),
  ).toEqual([
    ['u1', 'Computer Science', 2, 2, 3, 450],
    ['u2', 'Chemistry', 1, 0, 0, 0],
  ]);
  expect(JSON.stringify(page)).not.toMatch(/w1|Avery/);
  const refused = await w.run((s) =>
    orgUnitTotals(admin(), { orgPath: `orgs/${ORG}`, ...RANGE }, s, deps),
  );
  expect(refused.ok).toBe(false);
});

it('[R-RPT-014] organization totals page through the units instead of cutting them off', async () => {
  const { w, deps } = setup();
  const input = { orgPath: `orgs/${ORG}`, ...RANGE, limit: 1 };
  const first = unwrapRead(await w.run((s) => orgUnitTotals(orgAdmin(), input, s, deps)));
  expect(first.rows.map((u) => u.unitId)).toEqual(['u1']);
  expect(first.next).toBe('u1');
  const second = unwrapRead(
    await w.run((s) => orgUnitTotals(orgAdmin(), { ...input, afterId: 'u1' }, s, deps)),
  );
  expect(second.rows.map((u) => u.unitId)).toEqual(['u2']);
});

it('[R-RPT-014] a unit with more than one page of members is counted in full, and one too large is refused', async () => {
  const { w, deps } = setup();
  const member = { roles: ['worker'], active: true, defaultGradingMinutesPerWeek: 60 };
  for (let n = 0; n < 1100; n += 1)
    w.store.seedMember(`${UNIT_PATH}/memberships/m${String(n).padStart(5, '0')}`, member);
  const input = { orgPath: `orgs/${ORG}`, ...RANGE, limit: 1 };
  const page = unwrapRead(await w.run((s) => orgUnitTotals(orgAdmin(), input, s, deps)));
  expect(page.rows[0]?.workers).toBe(1102);
  for (let n = 1100; n < 10_100; n += 1)
    w.store.seedMember(`${UNIT_PATH}/memberships/m${String(n).padStart(5, '0')}`, member);
  expect(await codeOf(w.run((s) => orgUnitTotals(orgAdmin(), input, s, deps)))).toBe('TOO_LARGE');
});

it('refuses bad requests: unknown fields, bad limits, bad ranges, a range over six months, a bad week', async () => {
  const { w, deps, hours } = setup();
  const bad = [
    { unitPath: UNIT_PATH, ...RANGE, limit: 0 },
    { unitPath: UNIT_PATH, ...RANGE, extra: 1 },
    { unitPath: UNIT_PATH, from: RANGE.to, to: RANGE.from },
    { unitPath: UNIT_PATH, from: 'x', to: 'y' },
    { unitPath: UNIT_PATH, from: RANGE.from, to: '2028-01-01T00:00:00.000Z' },
    { unitPath: UNIT_PATH, ...RANGE, weekKey: '2027-W99' },
    { unitPath: UNIT_PATH, ...RANGE, weekKey: 'x' },
    { unitPath: UNIT_PATH, ...RANGE, afterId: '../x' },
    null,
  ];
  for (const b of bad)
    expect(await codeOf(w.run((s) => coverage(admin(), b, s, deps)))).toBe('INVALID_INPUT');
  expect(await codeOf(w.run((s) => coverage(admin(), { unitPath: UNIT_PATH }, s, deps)))).toBe(
    'INVALID_INPUT',
  );
  expect(
    await codeOf(
      w.run((s) => hoursExport(admin(), { unitPath: UNIT_PATH, acknowledged: true }, s, hours)),
    ),
  ).toBe('INVALID_INPUT');
  expect(
    await codeOf(w.run((s) => orgUnitTotals(orgAdmin(), { orgPath: 'orgs/o1' }, s, deps))),
  ).toBe('INVALID_INPUT');
  const long = { orgPath: 'orgs/o1', from: RANGE.from, to: '2028-01-01T00:00:00.000Z' };
  expect(await codeOf(w.run((s) => orgUnitTotals(orgAdmin(), long, s, deps)))).toBe(
    'INVALID_INPUT',
  );
  const extra = { orgPath: 'orgs/o1', ...RANGE, x: 1 };
  expect(await codeOf(w.run((s) => orgUnitTotals(orgAdmin(), extra, s, deps)))).toBe(
    'INVALID_INPUT',
  );
});
