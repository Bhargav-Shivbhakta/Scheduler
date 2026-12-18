import type { Ctx } from '@scheduler/engine-identity';
import { expect, it } from 'vitest';
import { OVERCAP_PAGE, coordOvercapGet, coordOvercapList } from './coord-overcap';
import {
  ADMIN,
  ORG,
  REQUESTS,
  UNIT_PATH,
  asTrial,
  auditOf,
  coordWorld,
  failure,
  seedLedger,
  seedRequest,
} from './coord-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const list = (w: ApiWorld, extra: Record<string, unknown> = {}) =>
  coordOvercapList('tok', { unitPath: UNIT_PATH, state: 'pending', ...extra }, w.rt);
const get = (w: ApiWorld, id = 'r1') =>
  coordOvercapGet('tok', { requestPath: `${REQUESTS}/${id}` }, w.rt);
const reads = (w: ApiWorld) => auditOf(w).filter((a) => a['action'] === 'read');

function oneRequest() {
  const w = coordWorld();
  seedRequest(w, 'r1');
  seedLedger(w, 'w1', { u1: 600 });
  return w;
}

it('[R-API-045] overcap.list: a coordinator’s own request is never approvable by them and is logged as a self read', async () => {
  const w = coordWorld(['w1', 'a1']);
  w.store.seedMember(`${UNIT_PATH}/memberships/a1`, {
    roles: ['worker', 'unit_admin'],
    active: true,
    defaultGradingMinutesPerWeek: 600,
    workerAccess: {
      startsAt: '2020-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T00:00:00.000Z',
      kind: 'term',
      termIds: [],
      setBy: 'import',
      noticeSentFor: null,
    },
  });
  w.ctx = { ...ADMIN, units: { u1: ['worker', 'unit_admin'] } };
  seedRequest(w, 'r1', 'w1');
  seedRequest(w, 'r2', 'a1');
  seedLedger(w, 'w1', { u1: 600 });
  seedLedger(w, 'a1', { u1: 600 });
  const rows = (await list(w)).rows as unknown as {
    personId: string;
    needsOtherCoordinator: boolean;
    numbers: { approvable: boolean };
  }[];
  expect(rows.map((r) => [r.personId, r.needsOtherCoordinator, r.numbers.approvable])).toEqual([
    ['w1', false, true],
    ['a1', true, false],
  ]);
  expect(reads(w).map((r) => [r['recipientKind'], r['subjectIds']])).toEqual([
    ['school_official', ['w1']],
    ['self', ['a1']],
  ]);
});

it('[R-API-035] overcap.list and overcap.get: each page and each get write one disclosure naming the people, with no minutes, names or titles', async () => {
  const w = coordWorld(['w1', 'w2', 'w3']);
  for (const [i, pid] of ['w1', 'w2', 'w3'].entries()) {
    seedRequest(w, `r${i}`, pid);
    seedLedger(w, pid, { u1: 600 });
  }
  await list(w);
  await get(w, 'r1');
  const logged = reads(w);
  expect(logged).toHaveLength(2);
  expect(logged[0]).toMatchObject({
    subjectIds: ['w1', 'w2', 'w3'],
    recipient: 'a1',
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
  });
  expect(logged[1]).toMatchObject({ subjectIds: ['w2'], purpose: 'review' });
  expect(JSON.stringify(logged)).not.toMatch(/Name w|midterm|600|90/);
});

it('[R-API-037] overcap: in a trial org the list is an empty page and get is NOT_AUTHORIZED, audited', async () => {
  const w = oneRequest();
  asTrial(w);
  expect(await list(w)).toEqual({ rows: [], nextAfter: null });
  expect((await failure(get(w))).code).toBe('NOT_AUTHORIZED');
  expect(auditOf(w).filter((a) => a['action'] === 'read.denied')).toHaveLength(1);
});

it('[R-API-038] overcap: org admin, host and another unit’s admin are refused and each refusal is audited; no disclosure is written', async () => {
  const w = oneRequest();
  const callers: Ctx[] = [
    { orgId: ORG, pid: 'o9', oa: true, units: {} },
    { orgId: ORG, pid: 'h1', oa: false, units: { u1: ['host' as const] } },
    { orgId: ORG, pid: 'a2', oa: false, units: { u2: ['unit_admin' as const] } },
  ];
  for (const c of callers) {
    w.ctx = c;
    expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
    expect((await failure(get(w))).code).toBe('NOT_AUTHORIZED');
  }
  const refusals = auditOf(w).filter((a) =>
    ['read.denied', 'overcap.refused'].includes(String(a['action'])),
  );
  expect(refusals).toHaveLength(6);
  expect(reads(w)).toHaveLength(0);
});

it('[R-API-039] overcap: a records-only session is refused on list and get', async () => {
  const w = oneRequest();
  w.ctx = { orgId: ORG, pid: 'w1', oa: false, units: {}, recordsOnly: true };
  expect((await failure(list(w))).code).toBe('NOT_AUTHORIZED');
  expect((await failure(get(w))).code).toBe('NOT_AUTHORIZED');
});

it('[R-API-042] overcap.list: an empty unit is an empty page with a null cursor; 30 requests come in pages of 25 and 5 with no duplicates', async () => {
  const empty = coordWorld();
  expect(await list(empty)).toEqual({ rows: [], nextAfter: null });
  expect(auditOf(empty).map((a) => a['action'])).toEqual(['overcap.listedEmpty']);
  const w = coordWorld();
  for (let i = 0; i < 30; i += 1) seedRequest(w, `r${String(i).padStart(2, '0')}`);
  seedLedger(w, 'w1', { u1: 600 });
  const first = await list(w, { limit: 100 });
  expect(first.rows).toHaveLength(OVERCAP_PAGE);
  const rest = await list(w, { afterId: first.nextAfter });
  expect(rest.rows).toHaveLength(5);
  expect(rest.nextAfter).toBeNull();
  const ids = [...first.rows, ...rest.rows].map((r) => (r as { id: string }).id);
  expect(new Set(ids).size).toBe(30);
});

it('[R-API-032] overcap.get: the requesting worker gets the plain view with no display fields or numbers', async () => {
  const w = oneRequest();
  w.ctx = { orgId: ORG, pid: 'w1', oa: false, units: { u1: ['worker'] } };
  const row = (await get(w)) as unknown as Record<string, unknown>;
  expect(row['personId']).toBe('w1');
  for (const k of ['numbers', 'displayName', 'examTitle', 'courseCode'])
    expect(row[k]).toBeUndefined();
  expect(reads(w)[0]).toMatchObject({ recipientKind: 'self', subjectIds: ['w1'] });
});
