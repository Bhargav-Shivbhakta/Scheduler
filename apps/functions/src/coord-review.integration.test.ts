import type { Ctx } from '@scheduler/engine-identity';
import { expect, it } from 'vitest';
import * as events from './coord-events';
import * as imports from './coord-imports';
import * as members from './coord-members';
import * as overcap from './coord-overcap';
import * as session from './coord-session';
import { ADMIN, ORG, REQUESTS, UNIT_PATH, asTrial, auditOf } from './coord-world.fakes';
import { coordWorld, failure, seedLedger, seedRequest } from './coord-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const get = (w: ApiWorld, path: string) =>
  overcap.coordOvercapGet('tok', { requestPath: path }, w.rt);
const list = (w: ApiWorld) =>
  overcap.coordOvercapList('tok', { unitPath: UNIT_PATH, state: 'pending' }, w.rt);
const denied = (w: ApiWorld) => auditOf(w).filter((a) => a['action'] === 'read.denied');
const U2 = `orgs/${ORG}/units/u2/overcapRequests`;

it('[R-API-038] overcap.get: another unit, another org and a missing request all answer the same, and each is audited', async () => {
  const w = coordWorld();
  seedRequest(w, 'r1');
  seedLedger(w, 'w1', { u1: 600 });
  w.store.seed(`${U2}/x1`, { personId: 'w1' });
  const known = await failure(get(w, `${U2}/x1`));
  expect(known.code).toBe('NOT_AUTHORIZED');
  for (const path of [`${U2}/missing`, 'orgs/o2/units/u1/overcapRequests/r1', `${REQUESTS}/nope`])
    expect(await failure(get(w, path))).toEqual(known);
  expect(denied(w)).toHaveLength(4);
  expect(JSON.stringify(denied(w))).not.toContain('o2/units');
  expect(await get(w, `${REQUESTS}/r1`)).toMatchObject({ id: 'r1' });
});

it('[R-API-038] overcap.get: another worker of the same unit and a missing request look the same', async () => {
  const w = coordWorld();
  seedRequest(w, 'r1', 'w1');
  w.ctx = { orgId: ORG, pid: 'w2', oa: false, units: { u1: ['worker'] } };
  const other = await failure(get(w, `${REQUESTS}/r1`));
  expect(await failure(get(w, `${REQUESTS}/nope`))).toEqual(other);
  expect(other.code).toBe('NOT_AUTHORIZED');
});

it('[R-API-032] overcap.list: one worker whose numbers cannot be built shows no numbers and is not approvable; the page still works', async () => {
  const w = coordWorld(['w1', 'w2']);
  seedRequest(w, 'r1', 'w1');
  seedRequest(w, 'r2', 'ghost');
  seedLedger(w, 'w1', { u1: 600 });
  const rows = (await list(w)).rows as unknown as Record<string, unknown>[];
  expect(rows.map((r) => r['personId'])).toEqual(['w1', 'ghost']);
  expect(rows[0]).toHaveProperty('numbers');
  expect(rows[1]).not.toHaveProperty('numbers');
  expect(rows[1]).toMatchObject({ approvable: false });
});

it('[R-API-037] overcap.list: in a trial org the empty page writes the ordinary empty-page audit entry', async () => {
  const w = coordWorld();
  asTrial(w);
  expect(await list(w)).toEqual({ rows: [], nextAfter: null });
  expect(auditOf(w).map((a) => a['action'])).toEqual(['overcap.listedEmpty']);
});

type Fn = (t: unknown, d: unknown, rt: never) => Promise<unknown>;
const CALLABLES = [events, imports, members, overcap, session].flatMap((m) =>
  Object.entries(m).filter(([, v]) => typeof v === 'function'),
) as [string, Fn][];

it('[R-API-039] the six callables are found from the modules’ exports', () => {
  expect(CALLABLES.map(([n]) => n).sort()).toEqual([
    'coordOvercapGet',
    'coordOvercapList',
    'eventsListUnit',
    'importsGet',
    'membersList',
    'sessionMe',
  ]);
});

it('[R-API-039] every callable resolves the session before it reads the input: signed out with a bad body is the session error', async () => {
  const w = coordWorld();
  w.ctx = null;
  for (const [name, fn] of CALLABLES) {
    const e = await failure(fn('tok', { junk: 1 }, w.rt as never));
    expect([name, e.code]).toEqual([name, 'SESSION_EXPIRED']);
  }
});

it('[R-API-039] a records-only session holding every unit role is refused by every callable but session.me, which answers recordsOnly', async () => {
  const w = coordWorld();
  w.ctx = {
    orgId: ORG,
    pid: 'a1',
    oa: true,
    units: { u1: ['worker', 'host', 'unit_admin'] },
    recordsOnly: true,
  };
  seedRequest(w, 'r1');
  const inputs: Record<string, unknown> = {
    coordOvercapGet: { requestPath: `${REQUESTS}/r1` },
    coordOvercapList: { unitPath: UNIT_PATH, state: 'pending' },
    eventsListUnit: { unitPath: UNIT_PATH, from: '2027-03-01', to: '2027-03-31' },
    importsGet: { jobPath: `${UNIT_PATH}/imports/j1` },
    membersList: { unitPath: UNIT_PATH },
  };
  for (const [name, fn] of CALLABLES) {
    if (name === 'sessionMe') {
      expect(await fn('tok', {}, w.rt as never)).toEqual({
        orgId: ORG,
        orgKind: 'live',
        recordsOnly: true,
        roles: [],
        units: [],
      });
    } else {
      const e = await failure(fn('tok', inputs[name], w.rt as never));
      expect([name, e.code]).toEqual([name, 'NOT_AUTHORIZED']);
    }
  }
});

it('[R-API-038] the platform owner, who belongs to no organization, is refused by overcap.get', async () => {
  const w = coordWorld();
  seedRequest(w, 'r1');
  w.ctx = { orgId: 'platform', pid: 'owner', oa: false, units: {} } as Ctx;
  expect((await failure(get(w, `${REQUESTS}/r1`))).code).toBe('NOT_AUTHORIZED');
  w.ctx = ADMIN;
});

it('[R-API-041] members.list: a setter whose name holds an @ is never shown with it', async () => {
  const w = coordWorld();
  w.store.seed(`orgs/${ORG}/people/a1`, { displayName: 'boss@x.test', status: 'active' });
  w.store.seedMember(`${UNIT_PATH}/memberships/w1`, {
    roles: ['worker'],
    active: true,
    workerAccess: {
      startsAt: '2020-01-01T00:00:00.000Z',
      endsAt: '2099-01-01T00:00:00.000Z',
      kind: 'temporary',
      termIds: [],
      setBy: 'coordinator',
      noticeSentFor: null,
    },
    updatedBy: 'a1',
  });
  const out = await members.membersList('tok', { unitPath: UNIT_PATH }, w.rt);
  expect(out.members.find((m) => m.personId === 'w1')?.setBy?.displayName).toBe('ISA a1');
  expect(JSON.stringify(out)).not.toContain('@');
});

it('[R-API-041] a real name equal to someone’s fallback, and a name with an @, are handled before clashes are counted', async () => {
  const { displayNames } = await import('./coord-common');
  const out = displayNames([
    { pid: 'xx1234', name: 'ISA 1234' },
    { pid: 'yy1234', name: undefined },
    { pid: 'zz9999', name: 'a@b.test' },
    { pid: 'ww9999', name: undefined },
  ]);
  expect(out.get('xx1234')).toBe('ISA 1234');
  expect(out.get('yy1234')).toBe('ISA yy1234');
  expect(out.get('zz9999')).toBe('ISA zz9999');
  expect(out.get('ww9999')).toBe('ISA ww9999');
});
