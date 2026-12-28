import type { Firestore } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import {
  createDirectoryPort,
  createOrgSource,
  createRateLimiter,
  createRecipientPort,
} from './notifications-adapters';

type Doc = { id: string; path: string; data: object };
/** A small Firestore stand-in: documents by path, with the few queries the adapters use. */
function fakeDb(docs: Doc[]): Firestore {
  const snap = (list: Doc[]) => ({
    docs: list.map((d) => ({
      id: d.id,
      data: () => d.data,
      ref: { parent: { parent: { id: d.path.split('/')[3] } } },
    })),
  });
  const direct = (col: string) =>
    docs.filter(
      (d) => d.path.startsWith(`${col}/`) && d.path.split('/').length === col.split('/').length + 1,
    );
  const query = (list: Doc[]) => {
    const q: Record<string, unknown> = {
      where: (field: string, op: string, value: unknown) =>
        query(
          list.filter((d) =>
            op === 'array-contains'
              ? ((d.data as Record<string, unknown[]>)[field] ?? []).includes(value)
              : (d.data as Record<string, unknown>)[field] === value,
          ),
        ),
      limit: () => q,
      get: () => Promise.resolve(snap(list)),
    };
    return q;
  };
  return {
    doc: (path: string) => ({
      get: () => {
        const found = docs.find((d) => d.path === path);
        return Promise.resolve({ exists: found !== undefined, data: () => found?.data });
      },
    }),
    collection: (col: string) => query(direct(col)),
    collectionGroup: () => query(docs.filter((d) => d.path.includes('/memberships/'))),
  } as unknown as Firestore;
}
const d = (path: string, data: object): Doc => ({
  id: path.split('/').at(-1) as string,
  path,
  data,
});
const person = { status: 'active', emailLower: 'w@u.test' };
const member = (unit: string, roles: string[], active = true) =>
  d(`orgs/o1/units/${unit}/memberships/p1`, { orgId: 'o1', personId: 'p1', roles, active });

it('resolves an active member with the address on record and up to 5 devices', async () => {
  const db = fakeDb([
    d('orgs/o1/people/p1', person),
    member('u1', ['worker']),
    d('orgs/o1/people/p1/devices/a', { token: 't1', expiresAt: '2027-04-01T00:00:00.000Z' }),
    d('orgs/o1/people/p1/devices/c', { token: 'old', expiresAt: '2027-02-01T00:00:00.000Z' }),
    d('orgs/o1/people/p1/devices/b', { token: 5 }),
  ]);
  const port = createRecipientPort(db, () => new Date('2027-03-01T00:00:00.000Z'));
  expect(await port.resolve('o1', 'p1', 'worker', 'u1')).toEqual({
    member: true,
    email: 'w@u.test',
    pushTokens: ['t1'],
    trial: false,
  });
  expect((await port.resolve('o1', 'p1', 'worker', 'org')).member).toBe(true);
  expect((await port.resolve('o1', 'p1', 'host', 'u1')).member).toBe(false);
  expect((await port.resolve('o1', 'p1', 'worker', 'u2')).member).toBe(false);
});

const NOW = () => new Date('2027-03-01T00:00:00.000Z');
const resolveIn = (docs: Doc[]) =>
  createRecipientPort(fakeDb(docs), NOW).resolve('o1', 'p1', 'worker', 'u1');

it('treats a removed or missing person, or an inactive membership, as not a member with no address', async () => {
  const gone = [d('orgs/o1/people/p1', { ...person, status: 'removed' }), member('u1', ['worker'])];
  expect(await resolveIn(gone)).toEqual({
    member: false,
    email: null,
    pushTokens: [],
    trial: false,
  });
  expect((await resolveIn([])).member).toBe(false);
  expect(
    (await resolveIn([d('orgs/o1/people/p1', person), member('u1', ['worker'], false)])).member,
  ).toBe(false);
  const noMail = [d('orgs/o1/people/p1', { status: 'active' }), member('u1', ['worker'])];
  expect((await resolveIn(noMail)).email).toBeNull();
});

it('lists hosts, active unit admins and the event start', async () => {
  const event = 'orgs/o1/units/u1/events/e1';
  const db = fakeDb([
    d(event, { hostIds: ['h1', 7], startsAt: '2027-03-10T18:00:00.000Z' }),
    d('orgs/o1/units/u1/memberships/a1', { roles: ['unit_admin'], active: true }),
    d('orgs/o1/units/u1/memberships/a2', { roles: ['unit_admin'], active: false }),
    d('orgs/o1/units/u1/memberships/w1', { roles: ['worker'], active: true }),
  ]);
  const dir = createDirectoryPort(db);
  expect(await dir.hostsOf('o1', event)).toEqual(['h1']);
  expect(await dir.adminsOf('o1', 'u1')).toEqual(['a1']);
  expect(await dir.startOf('o1', event)).toBe('2027-03-10T18:00:00.000Z');
  const bare = createDirectoryPort(fakeDb([d(event, {})]));
  expect(await bare.hostsOf('o1', event)).toEqual([]);
  expect(await bare.startOf('o1', event)).toBeNull();
});

it('lists active organizations that have a time zone', async () => {
  const db = fakeDb([
    d('orgs/o1', { status: 'active' }),
    d('orgs/o1/public/profile', { timezone: 'America/Los_Angeles' }),
    d('orgs/o2', { status: 'active' }),
    d('orgs/o3', { status: 'pending' }),
  ]);
  const real = db.collection.bind(db);
  (db as unknown as { collection: unknown }).collection = (c: string) =>
    c === 'orgs'
      ? {
          where: () => ({
            limit: () => ({ get: () => Promise.resolve({ docs: [{ id: 'o1' }, { id: 'o2' }] }) }),
          }),
        }
      : real(c);
  expect(await createOrgSource(db).activeOrgs()).toEqual([
    { orgId: 'o1', timeZone: 'America/Los_Angeles' },
  ]);
});

it('limits a feed key to 60 requests an hour on one instance', async () => {
  let t = 0;
  const limiter = createRateLimiter(() => t, 2, 1000);
  expect(await limiter.allow('k')).toBe(true);
  expect(await limiter.allow('k')).toBe(true);
  expect(await limiter.allow('k')).toBe(false);
  expect(await limiter.allow('other')).toBe(true);
  t = 1000;
  expect(await limiter.allow('k')).toBe(true);
  expect(createRateLimiter(() => 0)).toBeDefined();
});

it('[R-NOT-021] reads the address of a person who was just removed, for the one-time removal notice', async () => {
  const removed = [d('orgs/o1/people/p1', { ...person, status: 'removed' })];
  const port = createDirectoryPort(fakeDb(removed));
  expect(await port.emailOf('o1', 'p1')).toBe(person.emailLower);
  expect(await port.emailOf('o1', 'nobody')).toBeNull();
  const none = createDirectoryPort(fakeDb([d('orgs/o1/people/p2', { status: 'removed' })]));
  expect(await none.emailOf('o1', 'p2')).toBeNull();
});

it('[R-PRV-034] a recipient in a trial org is marked trial, so every notice gets the prefix and footer', async () => {
  const db = fakeDb([
    d('orgs/o1', { kind: 'trial' }),
    d('orgs/o1/people/p1', person),
    member('u1', ['worker']),
  ]);
  const port = createRecipientPort(db, () => new Date('2027-03-01T00:00:00.000Z'));
  expect((await port.resolve('o1', 'p1', 'worker', 'u1')).trial).toBe(true);
});
