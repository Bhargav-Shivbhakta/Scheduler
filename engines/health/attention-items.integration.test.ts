import { expect, it } from 'vitest';
import { tickOrg } from './run';
import { ORG, UNIT, finding, page, port, setup } from './testing.fakes';
import type { Finding } from './types';

const DAY = 24 * 3_600_000;

const seen = (list: Finding[]) =>
  port('H-13', () => Promise.resolve(page({ checked: list.length, needs: list })));
const items = (t: ReturnType<typeof setup>) =>
  t.store.list(`${UNIT}/attention`).map((p) => t.store.at(p) as Record<string, unknown>);

it('[R-HLT-007] the same fault on two nights is one item, and only lastSeenAt moves', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding()])]));
  const first = items(t)[0];
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([seen([finding()])]));
  const all = items(t);
  expect(all).toHaveLength(1);
  expect(all[0]?.['createdAt']).toBe(first?.['createdAt']);
  expect(all[0]?.['lastSeenAt']).not.toBe(first?.['lastSeenAt']);
  expect(all[0]).toMatchObject({ kind: 'H-13', status: 'open', category: 'attendance' });
  expect(t.store.at(`${UNIT}/attentionMeta/open`)).toMatchObject({ count: 1 });
});

it('[R-HLT-007] an item whose condition cleared is resolved on the next run', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding()])]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([seen([])]));
  expect(items(t)[0]).toMatchObject({ status: 'resolved', resolvedHow: 'condition_cleared' });
  expect(t.store.at(`${UNIT}/attentionMeta/open`)).toMatchObject({ count: 0 });
});

it('[R-HLT-007] an item cleared by someone acting is resolved as by_action', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding()])]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([seen([])], { resolvedHow: () => Promise.resolve('by_action') }));
  expect(items(t)[0]).toMatchObject({ resolvedHow: 'by_action' });
});

it('[R-HLT-007] a check that failed or was cut short resolves nothing', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding()])]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([port('H-13', () => Promise.reject(new Error('x')))]));
  expect(items(t)[0]).toMatchObject({ status: 'open' });
});

it('[R-HLT-007] a fault that returns after it was resolved reopens as a new item and counts again', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding()])]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([seen([])]));
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([seen([finding()])]));
  expect(items(t)[0]).toMatchObject({ status: 'open' });
  expect(items(t)[0]).not.toHaveProperty('resolvedAt');
  expect(t.store.at(`${UNIT}/attentionMeta/open`)).toMatchObject({ count: 1 });
});

it('[R-HLT-007] ops items live in the ops list, not in a unit list', async () => {
  const t = setup();
  const ops = finding({ checkId: 'H-03', audience: 'ops', unitPath: undefined, subjectIds: [] });
  await tickOrg(ORG, t.deps([port('H-03', () => Promise.resolve(page({ needs: [ops] })))]));
  expect(items(t)).toHaveLength(0);
  expect(t.store.list(`orgs/${ORG}/healthOps/items`)).toHaveLength(1);
});

it('[R-HLT-007] one daily notice event per unit with new items, naming no one; none when nothing is new', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding(), finding({ targetPath: `${UNIT}/events/e2` })])]));
  const events = t.store.list(`orgs/${ORG}/domainEvents`).map((p) => t.store.at(p));
  expect(events).toEqual([
    expect.objectContaining({
      type: 'health.attentionNew',
      payload: { unitPath: UNIT, runDate: '2027-02-02' },
    }),
  ]);
  t.store.nowMs += DAY;
  await tickOrg(ORG, t.deps([seen([finding()])]));
  expect(t.store.list(`orgs/${ORG}/domainEvents`)).toHaveLength(1);
});

it('[R-HLT-007] a finding that is not well formed fails alone and the others are stored', async () => {
  const t = setup();
  const bad = finding({ targetPath: 'orgs/other/units/u1/events/e1' });
  await tickOrg(ORG, t.deps([seen([bad, finding()])]));
  expect(items(t)).toHaveLength(1);
  const run = t.store.at(`orgs/${ORG}/healthRuns/2027-02-02`) as {
    checks: Record<string, { failed: number; needsPerson: number }>;
  };
  expect(run.checks['H-13']).toMatchObject({ failed: 1, needsPerson: 1 });
});

it('[R-HLT-007] a unit holds at most 500 open items; more raise an alert and the list says it is full', async () => {
  const t = setup();
  t.store.put(`${UNIT}/attentionMeta/open`, { count: 500, capped: false });
  await tickOrg(ORG, t.deps([seen([finding()])]));
  expect(items(t)).toHaveLength(0);
  expect(t.logs).toContainEqual(['health.attentionCap', { orgId: ORG }]);
  expect(t.store.at(`${UNIT}/attentionMeta/open`)).toMatchObject({ capped: true });
});
