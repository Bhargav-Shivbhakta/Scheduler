import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { overCapList, unwrapRead } from './index';
import { OTHER_UNIT_PATH, UNIT_PATH, admin, codeOf, ctxOf } from './testing.fakes';
import { must } from './testing.must';
import { setup } from './testing.reports.seed';

const IN = { unitPath: UNIT_PATH };

it('[R-RPT-019] lists the pending requests on slots in this unit, with status, date and this unit\u2019s minutes', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(await w.run((s) => overCapList(admin(), IN, s, deps)));
  expect(page.rows).toEqual([
    {
      requestId: 'r1',
      personId: 'w2',
      displayName: 'Blake Reed',
      status: 'pending',
      weekKey: '2027-W14',
      expiresAt: '2027-04-06T17:00:00.000Z',
      requestedMinutes: 150,
    },
  ]);
  expect(page.next).toBeNull();
  expect(must(w.audit()[0])).toMatchObject({
    action: 'read',
    purpose: 'review',
    subjectIds: ['w2'],
    categories: ['hours'],
  });
});

it('[R-RPT-019] a worker who is over the limit only through other units does not appear, and nothing of other units is shown', async () => {
  const { w, deps } = setup();
  // w1 has 600 allocated here, 300 in the other unit and 400 worked: 1300, over the 1200 limit
  // across units, yet w1 has no pending request in THIS unit (only an approved one, and one in u2).
  const page = unwrapRead(await w.run((s) => overCapList(admin(), IN, s, deps)));
  expect(page.rows.map((r) => r.personId)).not.toContain('w1');
  expect(JSON.stringify(page)).not.toMatch(/w1|Avery|u2|Chemistry|\b90\b|\b300\b|1300/);
  expect(JSON.stringify(w.audit())).not.toMatch(/w1|r9/);
  const other = unwrapRead(
    await w.run((s) =>
      overCapList(ctxOf('a2', 'unit_admin', 'u2'), { unitPath: OTHER_UNIT_PATH }, s, deps),
    ),
  );
  expect(other.rows.map((r) => [r.personId, r.requestedMinutes])).toEqual([['w1', 90]]);
});

it('[R-RPT-019] the list code never selects or filters on the ledger, other units or an all-unit total', () => {
  const code = readFileSync(join(__dirname, 'over-cap-list.ts'), 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
    .join('\n');
  expect(code).not.toMatch(/ledger|hoursTx|\.\.\/hours|overSoft|memberships|allocat|AcrossUnits/i);
  expect(code).toMatch(/overcapRequests/);
});

it('[R-RPT-019] pages by request ID, and a stored request that is not valid fails closed', async () => {
  const { w, deps } = setup();
  w.store.seed(`${UNIT_PATH}/overcapRequests/r4`, {
    personId: 'w1',
    state: 'pending',
    weekKey: '2027-W14',
    requestedMinutes: 60,
    expiresAt: '2027-04-07T17:00:00.000Z',
  });
  const first = unwrapRead(await w.run((s) => overCapList(admin(), { ...IN, limit: 1 }, s, deps)));
  expect(first.next).toBe('r1');
  const rest = unwrapRead(
    await w.run((s) => overCapList(admin(), { ...IN, afterId: 'r1' }, s, deps)),
  );
  expect(rest.rows.map((r) => r.requestId)).toEqual(['r4']);
  w.store.seed(`${UNIT_PATH}/overcapRequests/r5`, {
    personId: 'w1',
    state: 'pending',
    weekKey: 'x',
  });
  expect(await codeOf(w.run((s) => overCapList(admin(), { ...IN, afterId: 'r4' }, s, deps)))).toBe(
    'RECORD_INVALID',
  );
  w.store.seed(`${UNIT_PATH}/overcapRequests/r5`, { state: 'pending' });
  expect(await codeOf(w.run((s) => overCapList(admin(), { ...IN, afterId: 'r4' }, s, deps)))).toBe(
    'RECORD_INVALID',
  );
});
