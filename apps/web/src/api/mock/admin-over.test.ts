import { expect, it } from 'vitest';
import { as, code, NOW, U1, U2 } from './admin-test-kit';

const approve = { kind: 'approve', coordinatorConfirmed: true, textVersion: 'coordinator-v1' };
const R1 = `${U1}/overcapRequests/r1`;
const R2 = `${U1}/overcapRequests/r2`;
const R3 = `${U1}/overcapRequests/r3`;

it('[R-UX-081] lists one unit soonest expiry first and writes a disclosure', async () => {
  const s = as('coordinator');
  const out = (await s.call('overcap.list', { unitPath: U1, state: 'pending' })) as {
    rows: { id: string }[];
  };
  expect(out.rows.map((r) => r.id)).toEqual(['r2', 'r1', 'r3']);
  expect(s.state.admin.disclosures).toContain('overcap.list:u1');
});

it('[R-UX-081] refuses another unit and a person who is not a coordinator, and audits the refusal', async () => {
  const s = as('coordinator');
  expect(await code(s.call('overcap.list', { unitPath: U2, state: 'pending' }))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(s.state.admin.audit).toContain('refused:overcap.list');
  for (const role of ['professor', 'orgadmin', 'owner', 'worker']) {
    const other = as(role);
    expect(await code(other.call('overcap.list', { unitPath: U1, state: 'pending' }))).toBe(
      'NOT_AUTHORIZED',
    );
  }
});

it('[R-UX-090] approve needs the confirmation and the right text version; decline a fixed reason', async () => {
  const s = as('coordinator');
  const bad = { kind: 'approve', coordinatorConfirmed: false, textVersion: 'coordinator-v1' };
  expect(
    await code(s.call('overcap.decide', { requestPath: R1, decision: bad as never, version: 1 })),
  ).toBe('INVALID_INPUT');
  const old = { ...approve, textVersion: 'coordinator-v0' };
  expect(
    await code(s.call('overcap.decide', { requestPath: R1, decision: old as never, version: 1 })),
  ).toBe('INVALID_INPUT');
  const free = { kind: 'decline', reason: 'because' };
  expect(
    await code(s.call('overcap.decide', { requestPath: R1, decision: free as never, version: 1 })),
  ).toBe('INVALID_INPUT');
});

it('[R-UX-090] a request this unit cannot approve gives OVER_CAP_NOT_APPROVABLE and can still be declined', async () => {
  const s = as('coordinator');
  expect(
    await code(
      s.call('overcap.decide', { requestPath: R2, decision: approve as never, version: 1 }),
    ),
  ).toBe('OVER_CAP_NOT_APPROVABLE');
  const done = await s.call('overcap.decide', {
    requestPath: R2,
    decision: { kind: 'decline', reason: 'staffing' },
    version: 1,
  });
  expect(done).toMatchObject({ state: 'declined', version: 2 });
});

it('[R-UX-090] a coordinator never decides their own request', async () => {
  const s = as('coordinator');
  expect(
    await code(
      s.call('overcap.decide', { requestPath: R3, decision: approve as never, version: 1 }),
    ),
  ).toBe('SELF_DECISION');
});

it('[R-UX-090] a second decision gets REQUEST_NOT_PENDING and a stale version VERSION_CONFLICT', async () => {
  const s = as('coordinator');
  expect(
    await code(
      s.call('overcap.decide', { requestPath: R1, decision: approve as never, version: 9 }),
    ),
  ).toBe('VERSION_CONFLICT');
  await s.call('overcap.decide', { requestPath: R1, decision: approve as never, version: 1 });
  expect(
    await code(
      s.call('overcap.decide', { requestPath: R1, decision: approve as never, version: 2 }),
    ),
  ).toBe('REQUEST_NOT_PENDING');
  expect(s.state.admin.disclosures.filter((d) => d === 'overcap.decide:u1').length).toBe(3);
});

it('[R-UX-090] a request past its expiry is REQUEST_EXPIRED, even before any job has run', async () => {
  const s = as('coordinator');
  const row = s.state.admin.requests[0];
  if (row === undefined) throw new Error('seed');
  row.expiresAt = new Date(NOW - 1000).toISOString();
  expect(
    await code(
      s.call('overcap.decide', {
        requestPath: row.requestPath,
        decision: approve as never,
        version: 1,
      }),
    ),
  ).toBe('REQUEST_EXPIRED');
  const got = (await s.call('overcap.get', { requestPath: row.requestPath })) as { state: string };
  expect(got.state).toBe('expired');
});

it('[R-UX-081] an unknown request path is REQUEST_NOT_FOUND', async () => {
  const s = as('coordinator');
  expect(await code(s.call('overcap.get', { requestPath: `${U1}/overcapRequests/zzz` }))).toBe(
    'REQUEST_NOT_FOUND',
  );
});

it("[R-UX-090] the numbers of a request are this department's only: exactly these keys, no total across departments", async () => {
  const s = as('coordinator');
  const out = (await s.call('overcap.list', { unitPath: U1, state: 'pending' })) as {
    rows: { numbers?: object }[];
  };
  for (const row of out.rows)
    expect(Object.keys(row.numbers ?? {}).sort()).toEqual(
      [
        'allocatedMinutes',
        'approvable',
        'limitMinutes',
        'maxGradingMinutes',
        'proctoringMinutes',
        'weekStart',
      ].sort(),
    );
});

it('[R-UX-090] a request can come without its numbers, and then it has none at all', async () => {
  const s = as('coordinator', 'live', ['noNumbers']);
  const out = (await s.call('overcap.list', { unitPath: U1, state: 'pending' })) as {
    rows: { numbers?: object }[];
  };
  expect(out.rows.length).toBeGreaterThan(0);
  for (const row of out.rows) expect('numbers' in row).toBe(false);
});
