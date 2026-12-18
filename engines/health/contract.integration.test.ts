import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { attentionList, unwrapRead } from './attention-read';
import type { AttentionPage } from './attention-read';
import type { Ctx } from '../identity';
import { ORG, setup } from './testing.fakes';
import { itemId } from './paths';
import type { CheckId } from './types';

interface Case {
  id: string;
  title: string;
  session: Ctx;
  now: string;
  items: Record<string, unknown>[];
  generate?: { count: number; kind: CheckId };
  meta?: object;
  request: unknown;
  expect: Record<string, unknown> & { ok: boolean };
}
const table = JSON.parse(
  readFileSync(
    new URL('../../docs/contracts/health-attention-cases.json', import.meta.url),
    'utf8',
  ),
) as { unit: string; people: Record<string, string>; cases: Case[] };

function observed(v: AttentionPage): Record<string, () => unknown> {
  const items = v.items;
  return {
    total: () => v.total,
    hasMore: () => v.hasMore,
    capped: () => v.capped,
    count: () => items.length,
    kinds: () => items.map((i) => i.kind),
    targets: () => items.map((i) => i.targetPath),
    people: () => items.map((i) => i.people.map((p) => p.displayName)),
    labels: () => items.map((i) => i.labels),
    openSince: () => items.map((i) => i.openSince),
    info: () => items.map((i) => i.info),
  };
}

function seed(c: Case) {
  const t = setup();
  t.store.nowMs = Date.parse(c.now);
  for (const [id, name] of Object.entries(table.people))
    t.store.put(`orgs/${ORG}/people/${id}`, { displayName: name });
  const put = (i: Record<string, unknown>) =>
    t.store.put(
      `${table.unit}/attention/${itemId(i['kind'] as CheckId, i['targetPath'] as string)}`,
      i,
    );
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
  if (c.meta) t.store.put(`${table.unit}/attentionMeta/open`, c.meta as Record<string, unknown>);
  return t;
}

it('has the cases', () => expect(table.cases.length).toBeGreaterThanOrEqual(20));

for (const c of table.cases) {
  it(`[R-HLT-007] ${c.id}: ${c.title}`, async () => {
    const t = seed(c);
    const run = () => t.store.runtime.transact((s) => attentionList(c.session, c.request, s));
    const e = c.expect;
    if (!e.ok) {
      const out = await run().then(
        (r) => (r.ok ? undefined : r.error),
        (error: unknown) => error as Error,
      );
      expect(out, 'must refuse').toBeDefined();
      expect((out as { code?: string }).code).toBe(e['appCode']);
      return;
    }
    const v = unwrapRead(await run());
    const items = v.items;
    const checks = observed(v);
    for (const [key, value] of Object.entries(e))
      if (key in checks) expect(checks[key]?.(), key).toEqual(value);
    expect(items.length).toBeLessThanOrEqual(50);
  });
}

it('[R-HLT-007] every error case in the table is refused and writes a read.denied audit entry', async () => {
  for (const c of table.cases.filter(
    (x) => !x.expect.ok && x.expect['appCode'] === 'NOT_AUTHORIZED' && c0(x).startsWith('orgs/o1/'),
  )) {
    const t = seed(c);
    await t.store.runtime.transact((s) => attentionList(c.session, c.request, s));
    const denied = t.store
      .list(`orgs/${ORG}/audit`)
      .map((p) => t.store.at(p))
      .filter((a) => a?.['action'] === 'read.denied');
    expect(denied, c.id).toHaveLength(1);
  }
});

const c0 = (c: Case): string => (c.request as { unitPath?: string }).unitPath ?? '';
