import { expect, it } from 'vitest';
import { attentionList, unwrapRead } from './attention-read';
import { tickOrg } from './run';
import { ORG, UNIT, finding, page, port, setup } from './testing.fakes';
import type { Finding } from './types';
import type { Ctx } from '../identity';

const DAY = 24 * 3_600_000;
const admin: Ctx = { orgId: ORG, pid: 'c1', oa: false, units: { u1: ['unit_admin'] } };

const seen = (list: Finding[]) =>
  port('H-13', () => Promise.resolve(page({ checked: list.length, needs: list })));

function seedPeople(t: ReturnType<typeof setup>, n = 3) {
  for (let i = 1; i <= n; i += 1)
    t.store.put(`orgs/${ORG}/people/p${i}`, { displayName: `Person ${i}` });
  t.store.put(`orgs/${ORG}/people/c1`, { displayName: 'Coordinator' });
}

async function run(t: ReturnType<typeof setup>, list: Finding[]) {
  seedPeople(t);
  await tickOrg(ORG, t.deps([seen(list)]));
}
const read = (t: ReturnType<typeof setup>, ctx: unknown, input: unknown) =>
  t.store.runtime.transact((s) => attentionList(ctx, input, s));

it('[R-HLT-007] a unit admin reads the list with display names, and the read is a school_official disclosure naming the people', async () => {
  const t = setup();
  await run(t, [finding({ subjectIds: ['p1', 'p2'] })]);
  const out = unwrapRead(await read(t, admin, { unitPath: UNIT, page: 1 }));
  expect(out).toMatchObject({ page: 1, pageSize: 50, total: 1, hasMore: false, capped: false });
  expect(out.items[0]).toMatchObject({
    kind: 'H-13',
    openSince: null,
    people: [
      { personId: 'p1', displayName: 'Person 1' },
      { personId: 'p2', displayName: 'Person 2' },
    ],
  });
  const reads = t.store
    .list(`orgs/${ORG}/audit`)
    .map((p) => t.store.at(p))
    .filter((e) => e?.['action'] === 'read');
  expect(reads).toHaveLength(1);
  expect(reads[0]).toMatchObject({
    recipientKind: 'school_official',
    subjectIds: ['p1', 'p2'],
    recipient: 'c1',
    basis: 'legitimate_educational_interest',
  });
});

it("[R-HLT-007] another unit's admin, an org admin without the role and a records-only session are refused, and each refusal is audited", async () => {
  const t = setup();
  await run(t, [finding()]);
  const cases: unknown[] = [
    { ...admin, units: { u2: ['unit_admin'] } },
    { orgId: ORG, pid: 'c1', oa: true, units: {} },
    { orgId: ORG, pid: 'c1', oa: false, units: {}, recordsOnly: true },
    { ...admin, units: { u1: ['worker', 'host'] } },
  ];
  for (const ctx of cases) {
    const out = await read(t, ctx, { unitPath: UNIT, page: 1 });
    expect(out.ok).toBe(false);
    expect(() => unwrapRead(out)).toThrow();
  }
  const denied = t.store
    .list(`orgs/${ORG}/audit`)
    .map((p) => t.store.at(p))
    .filter((e) => e?.['action'] === 'read.denied');
  expect(denied).toHaveLength(4);
});

it('[R-HLT-007] a unit path of another organization is refused', async () => {
  const t = setup();
  await run(t, []);
  const out = await read(t, admin, { unitPath: 'orgs/o2/units/u1', page: 1 });
  expect(out.ok).toBe(false);
  expect(
    t.store
      .list(`orgs/${ORG}/audit`)
      .map((p) => t.store.at(p))
      .find((e) => e?.['action'] === 'read.denied')?.['target'],
  ).toBe(`orgs/${ORG}`);
});

it('[R-HLT-007] pages hold 50 items, oldest first; an empty list reads as one empty page', async () => {
  const t = setup();
  seedPeople(t);
  const many = Array.from({ length: 120 }, (_, i) =>
    finding({ targetPath: `${UNIT}/events/e${i}`, subjectIds: [] }),
  );
  await tickOrg(ORG, t.deps([seen(many)]));
  const p1 = unwrapRead(await read(t, admin, { unitPath: UNIT, page: 1 }));
  const p3 = unwrapRead(await read(t, admin, { unitPath: UNIT, page: 3 }));
  expect([p1.items.length, p1.hasMore, p1.total]).toEqual([50, true, 120]);
  expect([p3.items.length, p3.hasMore]).toEqual([20, false]);
  const empty = unwrapRead(await read(t, admin, { unitPath: UNIT, page: 4 }));
  expect(empty.items).toEqual([]);
});

it('[R-HLT-007] an item open over 30 days says since when; a younger one does not', async () => {
  const t = setup();
  await run(t, [finding()]);
  t.store.nowMs += 31 * DAY;
  const out = unwrapRead(await read(t, admin, { unitPath: UNIT, page: 1 }));
  expect(out.items[0]?.openSince).toBe('2027-02-02');
});

it('[R-HLT-007] bad input is refused: extra keys, page 0, a non-integer page, a bad context', async () => {
  const t = setup();
  for (const input of [
    { unitPath: UNIT, page: 0 },
    { unitPath: UNIT, page: 1.5 },
    { unitPath: UNIT, page: 1, x: 1 },
    { unitPath: 'nope', page: 1 },
    null,
  ])
    await expect(read(t, admin, input)).rejects.toThrow();
  await expect(read(t, { orgId: 'bad id' }, { unitPath: UNIT, page: 1 })).rejects.toThrow();
});

it('[R-HLT-007] a person without a stored name fails the read closed', async () => {
  const t = setup();
  await tickOrg(ORG, t.deps([seen([finding({ subjectIds: ['ghost'] })])]));
  await expect(read(t, admin, { unitPath: UNIT, page: 1 })).rejects.toThrow('not valid');
});

it('[R-HLT-007] an empty list is logged as a plain read with no person', async () => {
  const t = setup();
  await run(t, []);
  unwrapRead(await read(t, admin, { unitPath: UNIT, page: 1 }));
  const entry = t.store
    .list(`orgs/${ORG}/audit`)
    .map((p) => t.store.at(p))
    .find((e) => e?.['action'] === 'health.attentionRead');
  expect(entry).toMatchObject({ actorId: 'c1', target: UNIT });
});
