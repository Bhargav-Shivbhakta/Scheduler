import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { runDeviceCleanup } from './devices';
import { doc, queue, sendOnce } from './sender.fakes';
import { runOutboxCleanup } from './retention';
import { runSender } from './sender';
import { devicePathOf } from './paths';
import { member, ORG, SLOT_PATH, TOKEN, World } from './testing.ports.fakes';
import type { SenderDeps } from './sender';

const NO_HOLDS = { holdsOf: () => Promise.resolve([]) };

/** A runner whose transactions fail whenever they read a path that contains `poison`. */
const poisoned = (w: World, poison: string): SenderDeps => ({
  ...w.sender(),
  run: (fn) =>
    w.run((tx) =>
      fn(
        Object.assign(Object.create(tx), {
          get: (p: string) =>
            p.includes(poison) ? Promise.reject(new Error('bad record')) : tx.get(p),
        }),
      ),
    ),
});

it('[R-NOT-027] one poisoned message does not stop the other messages of the run', async () => {
  const w = new World();
  w.people.set('pw2', member());
  const bad = await queue(w, 'unfilled_72', {}, 'pw1');
  const good = await queue(w, 'unfilled_72', {}, 'pw2');
  const summary = await runSender(poisoned(w, 'pw1'));
  expect(summary).toMatchObject({ due: 2, sent: 1, failed: 1 });
  expect(doc(w, good).status).toBe('sent');
  expect(doc(w, bad).status).toBe('queued');
  expect(w.logs.some(([m]) => m.startsWith('ops alert'))).toBe(true);
});

it('[R-NOT-027] push tries every device before the message is retried', async () => {
  const w = new World();
  w.people.set('pw1', member({ pushTokens: [TOKEN, `${TOKEN}2`, `${TOKEN}3`] }));
  let calls = 0;
  const push = {
    send: (r: { token: string }) => {
      calls += 1;
      return r.token === TOKEN
        ? Promise.reject(new Error('down'))
        : Promise.resolve('sent' as const);
    },
  };
  const path = await queue(w);
  await runSender({ ...w.sender(), push });
  expect(calls).toBe(3);
  expect(doc(w, path).status).not.toBe('sent');
});

it('[R-NOT-028] deletes finished messages 30 days after their last change, and only those', async () => {
  const w = new World();
  const old = await queue(w, 'unfilled_72', {}, 'pw1');
  await sendOnce(w);
  expect(doc(w, old).status).toBe('sent');
  const fresh = `orgs/${ORG}/outbox/fresh`;
  const queued = `orgs/${ORG}/outbox/waiting`;
  const sentAt = w.clock;
  w.store.seed(fresh, {
    status: 'sent',
    updatedAt: new Date(sentAt + 20 * 86_400_000).toISOString(),
  });
  w.store.seed(queued, { status: 'queued', updatedAt: '2000-01-01T00:00:00.000Z' });
  w.clock = sentAt + 31 * 86_400_000;
  const refs = [old, fresh, queued, `orgs/${ORG}/outbox/gone`].map((p) => ({
    orgId: ORG,
    id: p.slice(`orgs/${ORG}/outbox/`.length),
  }));
  const outbox = { listExpired: () => Promise.resolve(refs) };
  const run = { run: w.run, outbox, holds: NO_HOLDS, now: w.now, log: w.log };
  expect(await runOutboxCleanup(run)).toBe(1);
  expect(w.store.at(old)).toBeUndefined();
  expect(w.store.at(fresh)).toBeDefined();
  expect(w.store.at(queued)).toBeDefined();
  expect(await runOutboxCleanup(run)).toBe(0);
});

it('[R-NOT-028] pages through every expired message and survives one that cannot be read', async () => {
  const w = new World();
  const ids = Array.from({ length: 501 }, (_, i) => `m${i}`);
  for (const id of ids)
    w.store.seed(`orgs/${ORG}/outbox/${id}`, {
      status: 'failed',
      updatedAt: '2000-01-01T00:00:00.000Z',
    });
  const listed = () =>
    Promise.resolve(
      w.store
        .paths(`orgs/${ORG}/outbox/`)
        .map((p) => ({ orgId: ORG, id: p.split('/')[3] as string })),
    );
  const outbox = { listExpired: async (_c: string, n: number) => (await listed()).slice(0, n) };
  expect(
    await runOutboxCleanup({ run: w.run, outbox, holds: NO_HOLDS, now: w.now, log: w.log }),
  ).toBe(501);
  const failing = { listExpired: () => Promise.resolve([{ orgId: ORG, id: 'x' }]) };
  const run = () => Promise.reject(new Error('down'));
  expect(
    await runOutboxCleanup({ run, outbox: failing, holds: NO_HOLDS, now: w.now, log: w.log }),
  ).toBe(0);
  expect(w.logs.some(([m]) => m.includes('outbox message could not be swept'))).toBe(true);
});

it('[R-NOT-027] the device sweep pages through all expired records and skips one it cannot read', async () => {
  const w = new World();
  for (let i = 0; i < 501; i += 1)
    w.store.seed(devicePathOf(ORG, `p${i}`, 'd1'), {
      token: 'x',
      registeredAt: 'x',
      expiresAt: '2000-01-01T00:00:00.000Z',
    });
  const devices = {
    listExpired: (_n: string, limit: number) =>
      Promise.resolve(
        w.store
          .paths(`orgs/${ORG}/people/`)
          .filter((p) => p.includes('/devices/'))
          .slice(0, limit)
          .map((p) => ({ orgId: ORG, pid: p.split('/')[3] as string, slot: 'd1' })),
      ),
  };
  expect(await runDeviceCleanup({ run: w.run, devices, now: w.now, log: w.log })).toBe(501);
  const one = { listExpired: () => Promise.resolve([{ orgId: ORG, pid: 'p1', slot: 'd1' }]) };
  const run = () => Promise.reject(new Error('down'));
  expect(await runDeviceCleanup({ run, devices: one, now: w.now, log: w.log })).toBe(0);
  expect(await runDeviceCleanup({ run, devices: one, now: w.now })).toBe(0);
});

it('[R-NOT-031] a cancelled event reopens nothing and tells no host that a slot reopened (Legal L10-7)', async () => {
  const w = new World();
  const at = { path: SLOT_PATH, personId: 'pw1', unitId: 'u1' };
  w.store.seed(`orgs/${ORG}/domainEvents/a`, {
    type: 'slot.unassigned',
    payload: { ...at, reason: 'event_cancelled' },
    at: 'x',
  });
  const d = { now: w.now, newId: w.newId, run: w.run, directory: w.directory, log: w.log };
  expect(await consumeDomainEvent(d, ORG, 'a')).toBe('applied');
  expect(w.outbox().map((m) => m.kind)).toEqual(['shift_released']);
  expect(w.store.paths(`orgs/${ORG}/notificationJobs/`)).toEqual([]);
});

const seedOld = (w: World, id: string, recipientId: string) =>
  w.store.seed(`orgs/${ORG}/outbox/${id}`, {
    status: 'sent',
    recipientId,
    updatedAt: '2000-01-01T00:00:00.000Z',
  });

it("[R-NOT-028] a message under a legal hold is not swept, and a hold on one person keeps only that person's messages", async () => {
  const w = new World();
  seedOld(w, 'a', 'p1');
  seedOld(w, 'b', 'p2');
  const refs = ['a', 'b'].map((id) => ({ orgId: ORG, id }));
  const outbox = { listExpired: () => Promise.resolve(refs) };
  const holds = { holdsOf: () => Promise.resolve([{ subjectId: 'p1' }]) };
  expect(await runOutboxCleanup({ run: w.run, outbox, holds, now: w.now, log: w.log })).toBe(1);
  expect(w.store.at(`orgs/${ORG}/outbox/a`)).toBeDefined();
  expect(w.store.at(`orgs/${ORG}/outbox/b`)).toBeUndefined();
  const all = { holdsOf: () => Promise.resolve([{ category: 'notifications' }]) };
  expect(await runOutboxCleanup({ run: w.run, outbox, holds: all, now: w.now, log: w.log })).toBe(
    0,
  );
  const other = { holdsOf: () => Promise.resolve([{ category: 'attendance', subjectId: 'p1' }]) };
  expect(await runOutboxCleanup({ run: w.run, outbox, holds: other, now: w.now, log: w.log })).toBe(
    1,
  ); // a hold on another category does not hold it
  expect(w.store.at(`orgs/${ORG}/outbox/a`)).toBeUndefined();
});

it('[R-NOT-028] when the holds cannot be read nothing of that organization is swept', async () => {
  const w = new World();
  seedOld(w, 'a', 'p1');
  const outbox = { listExpired: () => Promise.resolve([{ orgId: ORG, id: 'a' }]) };
  const holds = { holdsOf: () => Promise.reject(new Error('down')) };
  expect(await runOutboxCleanup({ run: w.run, outbox, holds, now: w.now, log: w.log })).toBe(0);
  expect(w.store.at(`orgs/${ORG}/outbox/a`)).toBeDefined();
});
