import { expect, it } from 'vitest';
import { unwrapRead } from '../admin-reads';
import { ctxOf, DAY, errorOf, NOW, trailDocs, UNIT_PATH } from '../testing.fakes';
import type { World } from '../testing.fakes';
import { decideOverCap } from './decide';
import { getOverCapRequest, listOverCapRequests } from './reads';
import { ADMIN, APPROVE, ask, overWorld } from './testing.fakes';

const get = (w: World, ctx: unknown, path: string) =>
  w.runtime.transact((s) => getOverCapRequest(ctx, path, s));
const list = (w: World, ctx: unknown, query: unknown, unit = UNIT_PATH) =>
  w.runtime.transact((s) => listOverCapRequests(ctx, unit, query, s));
const reads = (w: World) => trailDocs(w.store).audit.filter((a) => a['action'] === 'read');

// who can read a request (R-PRV-031)
it('[R-PRV-031] [R-HRS-032] the worker reads their own request and it is logged as a self disclosure', async () => {
  const w = overWorld();
  const r = await ask(w);
  const row = unwrapRead(await get(w, ctxOf('w1'), r.requestPath));
  expect(row).toMatchObject({
    id: r.requestPath.split('/').pop(),
    state: 'pending',
    personId: 'w1',
  });
  expect(row.needsOtherCoordinator).toBe(true);
  expect(reads(w).at(-1)).toMatchObject({
    actorId: 'w1',
    target: r.requestPath,
    subjectIds: ['w1'],
    recipient: 'w1',
    recipientKind: 'self',
    basis: 'own_record',
    purpose: 'inspection',
    categories: ['hours'],
  });
});

it('[R-PRV-031] a unit admin reads it as a school official, naming the worker in the disclosure', async () => {
  const w = overWorld();
  const r = await ask(w);
  const row = unwrapRead(await get(w, ADMIN, r.requestPath));
  expect(row.needsOtherCoordinator).toBe(false);
  expect(reads(w).at(-1)).toMatchObject({
    actorId: 'a1',
    subjectIds: ['w1'],
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
    categories: ['hours'],
  });
});

it('[R-PRV-031] [R-HRS-032] hosts, other workers, org admins, other units and other orgs cannot read it, and each refusal is logged', async () => {
  const w = overWorld();
  const r = await ask(w);
  const nobody = [
    ctxOf('h1', 'host'),
    ctxOf('w2'),
    { orgId: 'o1', pid: 'a9', oa: true, units: {} },
    { orgId: 'o1', pid: 'a9', oa: false, units: { u2: ['unit_admin' as const] } },
  ];
  for (const c of nobody) {
    const out = await get(w, c, r.requestPath);
    expect(out.ok).toBe(false);
    expect(() => unwrapRead(out)).toThrow();
  }
  expect(trailDocs(w.store).audit.filter((a) => a['action'] === 'overcap.refused')).toHaveLength(4);
  expect(reads(w)).toHaveLength(0);
  const other = await get(
    w,
    { orgId: 'o2', pid: 'a9', oa: false, units: { u1: ['unit_admin'] } },
    r.requestPath,
  );
  expect(other.ok).toBe(false);
});

it('[R-PRV-031] deciding writes a disclosure naming the worker too', async () => {
  const w = overWorld();
  const r = await ask(w);
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  expect(reads(w).at(-1)).toMatchObject({
    actorId: 'a1',
    subjectIds: ['w1'],
    recipientKind: 'school_official',
    purpose: 'review',
  });
});

it('a request that does not exist is REQUEST_NOT_FOUND, and bad paths are refused', async () => {
  const w = overWorld();
  expect((await errorOf(get(w, ADMIN, `${UNIT_PATH}/overcapRequests/none`))).code).toBe(
    'REQUEST_NOT_FOUND',
  );
  expect((await errorOf(get(w, ADMIN, `${UNIT_PATH}/events/e1`))).code).toBe('INVALID_INPUT');
});

// listing requests
it('[R-PRV-031] a unit admin lists one state, one page at a time, logged with every worker named', async () => {
  const w = overWorld({ workers: ['w1', 'w2'], slots: 2 });
  await ask(w, 'w1');
  await ask(w, 'w2');
  const page = unwrapRead(await list(w, ADMIN, { state: 'pending', limit: 1 }));
  expect(page.rows).toHaveLength(1);
  expect(page.nextAfter).toBe(page.rows[0]?.id);
  const rest = unwrapRead(await list(w, ADMIN, { state: 'pending', afterId: page.nextAfter }));
  expect(rest.rows).toHaveLength(1);
  expect(rest.nextAfter).toBeNull();
  const logged = reads(w).map((r) => r['subjectIds'] as string[]);
  expect(logged.flat().sort()).toEqual(['w1', 'w2']);
  expect(unwrapRead(await list(w, ADMIN, { state: 'approved' })).rows).toEqual([]);
  expect(reads(w)).toHaveLength(2);
});

it('[R-API-045] a coordinator’s own request is logged as a separate self read, not in the school-official one', async () => {
  const w = overWorld({ workers: ['a1', 'w2'], slots: 2 });
  await ask(w, 'a1');
  await ask(w, 'w2');
  const self = { orgId: 'o1', pid: 'a1', oa: false, units: { u1: ['worker', 'unit_admin'] } };
  const page = unwrapRead(await list(w, self, { state: 'pending' }));
  expect(page.rows.map((r) => [r.personId, r.needsOtherCoordinator]).sort()).toEqual([
    ['a1', true],
    ['w2', false],
  ]);
  const logged = reads(w).map((r) => [r['recipientKind'], r['subjectIds']]);
  expect(logged).toEqual([
    ['school_official', ['w2']],
    ['self', ['a1']],
  ]);
});

it('[R-API-035] in a trial organization the list is logged with the trial labels', async () => {
  const w = overWorld();
  await ask(w, 'w1');
  const out = await w.runtime.transact((s) =>
    listOverCapRequests(ADMIN, UNIT_PATH, { state: 'pending' }, s, { trial: true }),
  );
  expect(unwrapRead(out).rows).toHaveLength(1);
  expect(reads(w).at(-1)).toMatchObject({
    recipientKind: 'trial_participant',
    basis: 'trial_consent',
    purpose: 'review',
    subjectIds: ['w1'],
  });
});

it('[R-HRS-057] a request past its expiry reads as expired before the job has run', async () => {
  const w = overWorld();
  await ask(w);
  w.clock = NOW + DAY;
  const page = unwrapRead(await list(w, ADMIN, { state: 'pending' }));
  expect(page.rows[0]).toMatchObject({ state: 'expired' });
});

it('refuses a caller who is not a unit admin of that unit, and bad queries', async () => {
  const w = overWorld();
  await ask(w);
  const denied = await list(w, ctxOf('w2'), { state: 'pending' });
  expect(denied.ok).toBe(false);
  expect(trailDocs(w.store).audit.filter((a) => a['action'] === 'overcap.refused')).toHaveLength(1);
  for (const q of [
    { state: 'closed' },
    { state: 'pending', limit: 0 },
    { state: 'pending', limit: 101 },
    { state: 'pending', afterId: '../x' },
    null,
  ])
    expect((await errorOf(list(w, ADMIN, q))).code).toBe('INVALID_INPUT');
  expect((await errorOf(list(w, ADMIN, { state: 'pending' }, 'orgs/o1'))).code).toBe(
    'INVALID_INPUT',
  );
});
