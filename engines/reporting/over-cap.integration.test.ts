import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { localOverCapSource, overCapList, unwrapRead } from './index';
import { OTHER_UNIT_PATH, UNIT_PATH, admin, codeOf, ctxOf } from './testing.fakes';
import { must } from './testing.must';
import { setup } from './testing.reports.seed';

const IN = { unitPath: UNIT_PATH };
const withSource = (deps: { notice: string }) => ({ ...deps, source: localOverCapSource });

it('[R-RPT-019] lists the pending requests on slots in this unit, with status, date and this unit\u2019s minutes', async () => {
  const { w, deps } = setup();
  const page = unwrapRead(await w.run((s) => overCapList(admin(), IN, s, withSource(deps))));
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
  const page = unwrapRead(await w.run((s) => overCapList(admin(), IN, s, withSource(deps))));
  expect(page.rows.map((r) => r.personId)).not.toContain('w1');
  expect(JSON.stringify(page)).not.toMatch(/w1|Avery|u2|Chemistry|\b90\b|\b300\b|1300/);
  expect(JSON.stringify(w.audit())).not.toMatch(/w1|r9/);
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
});

it('[R-RPT-019] the list code and its source never select or filter on the ledger, other units or an all-unit total', () => {
  const read = (f: string) =>
    readFileSync(join(__dirname, f), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
      .join('\n');
  for (const f of ['over-cap-list.ts', 'over-cap-source.ts'])
    expect(read(f), f).not.toMatch(
      /ledger|hoursTx|\.\.\/hours|overSoft|memberships|allocat|AcrossUnits/i,
    );
  expect(read('over-cap-source.ts')).toMatch(/overcapRequests/);
});

const valid = {
  personId: 'w1',
  unitId: 'u1',
  eventId: 'e1',
  slotPath: `${UNIT_PATH}/events/e1/slots/s2`,
  weekKey: '2027-W14',
  requestedMinutes: 60,
  state: 'pending',
  workerConfirmed: true,
  expiresAt: '2027-04-07T17:00:00.000Z',
};

it('[R-RPT-019] pages by request ID', async () => {
  const { w, deps } = setup();
  w.store.seed(`${UNIT_PATH}/overcapRequests/r4`, valid);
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

it('[R-RPT-019] every stored field is checked strictly: anything malformed fails closed with RECORD_INVALID', async () => {
  const bad: Record<string, unknown>[] = [
    { personId: '../x' },
    { personId: undefined },
    { unitId: 'u2' },
    { eventId: 7 },
    { slotPath: 'orgs/o1/units/u2/events/e1/slots/s1' },
    { slotPath: 5 },
    { weekKey: 'x' },
    { weekKey: '2027-W99' },
    { requestedMinutes: -1 },
    { requestedMinutes: 1.5 },
    { requestedMinutes: '60' },
    { workerConfirmed: 'yes' },
    { expiresAt: 'soon' },
    { expiresAt: undefined },
  ];
  for (const patch of bad) {
    const { w, deps } = setup();
    w.store.seed(`${UNIT_PATH}/overcapRequests/r4`, { ...valid, ...patch });
    const code = await codeOf(
      w.run((s) => overCapList(admin(), { ...IN, afterId: 'r1' }, s, withSource(deps))),
    );
    expect([JSON.stringify(patch), code]).toEqual([JSON.stringify(patch), 'RECORD_INVALID']);
  }
  const { w, deps } = setup();
  w.store.seed(`${UNIT_PATH}/overcapRequests/r4`, { ...valid, weekKey: 'x' });
  await codeOf(w.run((s) => overCapList(admin(), { ...IN, afterId: 'r1' }, s, withSource(deps))));
  expect(w.audit().some((e) => e['action'] === 'read')).toBe(false);
});

it('[R-RPT-019] a request past its expiry shows as expired, never pending, even before a job has run', async () => {
  const { w, deps } = setup();
  const list = async () =>
    unwrapRead(await w.run((s) => overCapList(admin(), IN, s, withSource(deps)))).rows;
  expect((await list()).map((r) => r.status)).toEqual(['pending']);
  w.clock = Date.parse('2027-04-06T17:00:00.000Z') - 1;
  expect((await list()).map((r) => r.status)).toEqual(['pending']);
  w.clock = Date.parse('2027-04-06T17:00:00.000Z');
  expect((await list()).map((r) => [r.requestId, r.status])).toEqual([['r1', 'expired']]);
});

it('[R-RPT-019] refuses a host or a worker through the source, and logs the refusal', async () => {
  const { w, deps } = setup();
  for (const ctx of [ctxOf('h1', 'host'), ctxOf('w1', 'worker')]) {
    const r = await w.run((s) => overCapList(ctx, IN, s, withSource(deps)));
    expect(r.ok).toBe(false);
  }
  expect(w.audit().map((e) => e['action'])).toEqual(['read.denied', 'read.denied']);
});
