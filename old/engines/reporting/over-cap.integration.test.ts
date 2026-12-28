import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { overCapList, unwrapRead } from './index';
import type { OverCapRequestRow } from './index';
import { OTHER_UNIT_PATH, UNIT_PATH, admin, ctxOf } from './testing.fakes';
import { fakeRequests } from './testing.over-cap.fakes';
import { setup } from './testing.reports.seed';

const IN = { unitPath: UNIT_PATH };
const row = (id: string, personId: string, over: Partial<OverCapRequestRow> = {}) => ({
  id,
  personId,
  weekKey: '2027-W14',
  requestedMinutes: 150,
  state: 'pending' as const,
  expiresAt: '2027-04-06T17:00:00.000Z',
  ...over,
});
const source = fakeRequests({
  [UNIT_PATH]: [row('r1', 'w2'), row('r4', 'w1', { requestedMinutes: 60 })],
  [OTHER_UNIT_PATH]: [row('r9', 'w1', { requestedMinutes: 90 })],
});
const withSource = (deps: { notice: string }) => ({ ...deps, source });

it('[R-RPT-019] lists the requests the source gives for this unit, with status, date and this unit\u2019s minutes', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(await w.run((s) => overCapList(admin(), IN, s, withSource(deps))));
  expect(page.rows[0]).toEqual({
    requestId: 'r1',
    personId: 'w2',
    displayName: 'Blake Reed',
    status: 'pending',
    weekKey: '2027-W14',
    expiresAt: '2027-04-06T17:00:00.000Z',
    requestedMinutes: 150,
  });
  expect(page.rows.map((r) => r.requestId)).toEqual(['r1', 'r4']);
  expect(page.next).toBeNull();
});

it('[R-RPT-019] another unit\u2019s list shows only that unit\u2019s minutes, and nothing of the first unit', async () => {
  const { w, deps } = setup();
  const other = unwrapRead(
    await w.run((s) =>
      overCapList(
        ctxOf('a2', 'unit_admin', 'u2'),
        { unitPath: OTHER_UNIT_PATH },
        s,
        withSource(deps),
      ),
    ),
  );
  expect(other.rows.map((r) => [r.personId, r.requestedMinutes])).toEqual([['w1', 90]]);
  expect(JSON.stringify(other)).not.toMatch(/r1|r4|\b150\b|Chemistry/);
});

it('[R-RPT-019] the list code never selects or filters on the ledger, other units or an all-unit total', () => {
  const text = readFileSync(join(__dirname, 'over-cap-list.ts'), 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
    .join('\n');
  expect(text).not.toMatch(/ledger|hoursTx|\.\.\/hours|overSoft|memberships|allocat|AcrossUnits/i);
  expect(text).not.toMatch(/overcapRequests/); // it reads no request document itself
});

it('[R-RPT-019] pages by request ID', async () => {
  const { w, deps } = setup();
  const first = unwrapRead(
    await w.run((s) => overCapList(admin(), { ...IN, limit: 1 }, s, withSource(deps))),
  );
  expect(first.next).toBe('r1');
  const rest = unwrapRead(
    await w.run((s) => overCapList(admin(), { ...IN, afterId: 'r1' }, s, withSource(deps))),
  );
  expect(rest.rows.map((r) => r.requestId)).toEqual(['r4']);
  expect(rest.next).toBeNull();
});

it('[R-RPT-019] a status the source reports as expired is shown as expired', async () => {
  const { w, deps } = setup();
  const lapsed = fakeRequests({ [UNIT_PATH]: [row('r1', 'w2', { state: 'expired' })] });
  const page = unwrapRead(
    await w.run((s) => overCapList(admin(), IN, s, { ...deps, source: lapsed })),
  );
  expect(page.rows.map((r) => r.status)).toEqual(['expired']);
});

it('[R-RPT-019] refuses a host or a worker through the source, and logs the refusal', async () => {
  const { w, deps } = setup();
  for (const ctx of [ctxOf('h1', 'host'), ctxOf('w1', 'worker')]) {
    const r = await w.run((s) => overCapList(ctx, IN, s, withSource(deps)));
    expect(r.ok).toBe(false);
  }
  expect(w.audit().map((e) => e['action'])).toEqual(['read.denied', 'read.denied']);
});
