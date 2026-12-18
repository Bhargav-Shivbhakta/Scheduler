import { readFileSync } from 'node:fs';
import { HttpsError } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import type { Ctx } from '@scheduler/engine-identity';

let session: Ctx = { orgId: 'o1', pid: 'c1', oa: false, units: {} };
vi.mock('@scheduler/engine-identity', async (original) => ({
  ...(await original<object>()),
  resolveSessionChecked: () => Promise.resolve(session),
}));

const { healthAttention, healthCallableCode } = await import('./health-handlers');
const { HealthError } = await import('@scheduler/engine-health');
const { HealthMemory } = await import('./health-test.fakes');
const { itemId } = await import('./health-ids.fakes');

interface Case {
  id: string;
  title: string;
  session: Ctx;
  now: string;
  items: Record<string, unknown>[];
  generate?: { count: number; kind: string };
  meta?: object;
  request: unknown;
  expect: Record<string, unknown> & { ok: boolean };
}
const table = JSON.parse(
  readFileSync(
    new URL('../../../docs/contracts/health-attention-cases.json', import.meta.url),
    'utf8',
  ),
) as { unit: string; people: Record<string, string>; cases: Case[] };

function seed(c: Case) {
  const m = new HealthMemory();
  m.nowMs = Date.parse(c.now);
  m.put('orgs/o1', { status: 'active' });
  m.put('orgs/o1/public/profile', { timezone: 'America/Los_Angeles' });
  for (const [id, name] of Object.entries(table.people))
    m.put(`orgs/o1/people/${id}`, { displayName: name });
  const put = (i: Record<string, unknown>) =>
    m.put(`${table.unit}/attention/${itemId(i['kind'] as string, i['targetPath'] as string)}`, i);
  c.items.forEach(put);
  for (let n = 0; n < (c.generate?.count ?? 0); n += 1)
    put({
      kind: c.generate?.kind,
      targetPath: `${table.unit}/events/g${n}`,
      status: 'open',
      audience: 'coordinator',
      category: 'attendance',
      subjectIds: ['p3'],
      labels: { course: 'CS 160' },
      createdAt: new Date(Date.parse('2027-01-30T00:00:00.000Z') + n * 3_600_000).toISOString(),
      lastSeenAt: '2027-02-02T10:00:00.000Z',
    });
  if (c.meta) m.put(`${table.unit}/attentionMeta/open`, c.meta as Record<string, unknown>);
  return m;
}

describe('health.attention handler runs the shared contract cases', () => {
  for (const c of table.cases) {
    it(`[R-HLT-007] ${c.id}: ${c.title}`, async () => {
      session = c.session;
      const m = seed(c);
      const rt = {
        identity: { transact: (fn: (d: never) => Promise<unknown>) => fn({} as never) } as never,
        health: m.runtime,
      };
      const call = () => healthAttention('token', c.request, rt);
      if (c.expect.ok) {
        const out = (await call()) as unknown as { total: number; items: unknown[] };
        if ('total' in c.expect) expect(out.total).toBe(c.expect['total']);
        if ('count' in c.expect) expect(out.items.length).toBe(c.expect['count']);
        return;
      }
      const error = await call().then(
        () => undefined,
        (e: unknown) => e,
      );
      const mapped = healthCallableCode(error);
      expect([mapped.code, mapped.appCode]).toEqual([c.expect['code'], c.expect['appCode']]);
      expect(() => {
        throw new HttpsError(mapped.code, mapped.message);
      }).toThrow();
    });
  }

  it('[R-HLT-008] a stored-record fault shows one plain sentence and an unknown error shows the generic one', () => {
    const e = healthCallableCode(new HealthError('RECORD_INVALID', 'Alex Doe'));
    expect(e).toMatchObject({
      code: 'internal',
      appCode: 'RECORD_INVALID',
      message: 'Something went wrong. Try again.',
    });
    expect(healthCallableCode(new Error('p1 has 120 min')).message).toBe(
      'Something went wrong. Try again.',
    );
  });
});
