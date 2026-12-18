import { expect, it, vi } from 'vitest';
import { ADMIN_FUNCTION_ID } from './function-ids-admin';
import type { OverCapRow } from '../types';
import { fetchOf, json, make as makeTransport } from './test-kit';

interface Page {
  readonly rows: readonly OverCapRow[];
  readonly nextAfter: string | null;
}
type Any = (name: string, input: unknown) => Promise<unknown>;
const make = (...a: Parameters<typeof makeTransport>) => {
  const t = makeTransport(...a);
  return { call: ((name, input) => (t.call as unknown as Any)(name, input)) as Any };
};

const row = (id: string) => ({
  id,
  personId: 'p1',
  weekKey: '2027-W02',
  requestedMinutes: 1500,
  reasonCode: 'exam_week',
  otherCampusJob: 'no',
  state: 'pending',
  expiresAt: '2027-01-12T00:00:00.000Z',
  version: 3,
  needsOtherCoordinator: false,
  extra: 'never kept',
});

it('the HTTP adapter: [R-UX-080] overcap.list posts to the real function and builds each request path from the unit', async () => {
  let seen: { url: string; body: string } | undefined;
  const fetchFn = fetchOf((url, init) => {
    seen = { url, body: String(init.body) };
    return json({ result: { rows: [row('r1'), row('r2')], nextAfter: 'r2' } });
  });
  const out = (await make(fetchFn).call('overcap.list', {
    unitPath: 'orgs/o1/units/u1',
    state: 'pending',
  })) as Page;
  expect(seen?.url).toBe('/api/overcap-list');
  expect(out.rows.map((r) => r.requestPath)).toEqual([
    'orgs/o1/units/u1/overcapRequests/r1',
    'orgs/o1/units/u1/overcapRequests/r2',
  ]);
  expect(out.nextAfter).toBe('r2');
  expect(Object.keys(out.rows[0] ?? {})).not.toContain('extra');
  expect(out.rows[0]?.numbers).toBeUndefined();
});

it('the HTTP adapter: [R-UX-080] overcap.get keeps the path it was asked for', async () => {
  const fetchFn = fetchOf(() => json({ result: row('r9') }));
  const path = 'orgs/o1/units/u1/overcapRequests/r9';
  const out = (await make(fetchFn).call('overcap.get', { requestPath: path })) as OverCapRow;
  expect(out.requestPath).toBe(path);
  expect(out.version).toBe(3);
});

it('the HTTP adapter: [R-UX-080] a missing list comes back as an empty page, not an error', async () => {
  const fetchFn = fetchOf(() => json({ result: {} }));
  const out = (await make(fetchFn).call('overcap.list', {
    unitPath: 'orgs/o1/units/u1',
    state: 'pending',
  })) as Page;
  expect(out).toEqual({ rows: [], nextAfter: null });
});

it('the HTTP adapter: [R-UX-080] reports.hours posts the organization path and passes the answer through', async () => {
  let body = '';
  const fetchFn = fetchOf((_u, init) => {
    body = String(init.body);
    return json({ result: { notice: 'n', rows: [], next: null } });
  });
  const out = await make(fetchFn).call('reports.hours', { orgPath: 'orgs/o1', from: 'a', to: 'b' });
  expect(JSON.parse(body)).toEqual({ data: { orgPath: 'orgs/o1', from: 'a', to: 'b' } });
  expect(out).toEqual({ notice: 'n', rows: [], next: null });
});

it('the HTTP adapter: [R-UX-080] a callable whose server work is not merged is refused with UNKNOWN and nothing is sent', async () => {
  const fetchFn = vi.fn();
  const t = make(fetchFn as unknown as typeof fetch);
  for (const name of [
    'walkIns.list',
    'health.attention',
    'members.list',
    'trialAdmin.list',
    'imports.get',
  ] as const) {
    await expect(t.call(name, {} as never), name).rejects.toMatchObject({ code: 'UNKNOWN' });
  }
  expect(fetchFn).not.toHaveBeenCalled();
});

it('the HTTP adapter: [R-UX-080] every wired admin callable posts to its own function id', async () => {
  const seen: string[] = [];
  const fetchFn = fetchOf((url) => {
    seen.push(url);
    return json({ result: {} });
  });
  const t = make(fetchFn);
  for (const name of Object.keys(ADMIN_FUNCTION_ID))
    await t.call(name as never, {} as never).catch(() => undefined);
  expect(seen).toEqual(Object.values(ADMIN_FUNCTION_ID).map((id) => `/api/${id}`));
});

it('the HTTP adapter: [R-UX-083] the server code is read from details, and the nested latest date is kept', async () => {
  const fetchFn = fetchOf(() =>
    json(
      {
        error: {
          status: 'FAILED_PRECONDITION',
          message: 'x',
          details: { appCode: 'END_AFTER_TERM', details: { latest: '2027-05-21' } },
        },
      },
      { status: 400 },
    ),
  );
  const err = await make(fetchFn)
    .call('access.extend', {
      unitPath: 'u',
      personId: 'p',
      newEndsOn: 'd',
      reason: 'correction',
      version: 1,
    })
    .catch((e: unknown) => e);
  expect(err).toMatchObject({ code: 'END_AFTER_TERM', details: { latest: '2027-05-21' } });
});
