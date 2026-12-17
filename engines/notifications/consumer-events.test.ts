import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { EVENT_PATH, ORG, SLOT_PATH, World } from './testing.ports.fakes';

const deps = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  directory: w.directory,
  log: (m: string, d: object) => void w.logs.push([m, d]),
});
const emit = (w: World, type: string, payload: unknown, id = 'ev1') =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });
const consume = (w: World, id = 'ev1') => consumeDomainEvent(deps(w), ORG, id);
const sent = (w: World) =>
  w
    .outbox()
    .map((m) => `${m.kind}>${m.recipientId}`)
    .sort();

it('tells hosts when an admin changes or cancels their event', async () => {
  const w = new World();
  emit(w, 'event.changed', { path: EVENT_PATH }, 'a');
  emit(w, 'event.cancelling', { path: EVENT_PATH }, 'b');
  for (const id of ['a', 'b']) await consume(w, id);
  expect(sent(w)).toEqual(['host_event_cancelled>ph1', 'host_event_changed>ph1']);
});

it('tells the worker about each over-20 decision and the coordinator about requests and expiry', async () => {
  const w = new World();
  const base = { path: SLOT_PATH, personId: 'pw1', unitId: 'u1' };
  for (const [id, type] of [
    ['a', 'requested'],
    ['b', 'approved'],
    ['c', 'declined'],
    ['d', 'expired'],
  ] as const)
    emit(w, `overcap.${type}`, base, id);
  for (const id of ['a', 'b', 'c', 'd']) await consume(w, id);
  expect(sent(w)).toEqual([
    'overcap_decided>pw1',
    'overcap_decided>pw1',
    'overcap_decided>pw1',
    'review_overcap>pa1',
    'review_overcap>pa1',
  ]);
  expect(
    w
      .outbox()
      .filter((m) => m.kind === 'overcap_decided')
      .map((m) => m.data['item'])
      .sort(),
  ).toEqual(['approved', 'declined', 'expired']);
});

it('[R-NOT-029] dead-letters a malformed required notice with an ops alert and no payload, and never sends', async () => {
  const w = new World();
  emit(w, 'slot.released', { path: SLOT_PATH, personId: 'a/b' });
  expect(await consume(w)).toBe('malformed');
  expect(await consume(w)).toBe('duplicate');
  expect(w.outbox()).toEqual([]);
  expect(w.store.paths(`orgs/${ORG}/notificationJobs/`)).toEqual([]);
  expect(w.logs).toEqual([
    [
      'ops alert: required notice could not be built, dead-lettered',
      { type: 'notifications.malformed' },
    ],
  ]);
  expect(w.store.at(`orgs/${ORG}/deadLetters/ev1`)).toMatchObject({ type: 'slot.released' });
  expect(JSON.stringify(w.store.at(`orgs/${ORG}/deadLetters/ev1`))).not.toContain('a/b');
  emit(w, 'event.locked', 'not an object', 'x');
  expect(await consume(w, 'x')).toBe('malformed');
});

it('a failing port rolls everything back, so the retry handles the event', async () => {
  const w = new World();
  emit(w, 'event.changed', { path: EVENT_PATH });
  const real = w.directory.hostsOf;
  w.directory.hostsOf = () => Promise.reject(new Error('directory down'));
  await expect(consume(w)).rejects.toThrow('directory down');
  expect(w.store.paths(`orgs/${ORG}/consumerMarks/`)).toEqual([]);
  w.directory.hostsOf = real;
  expect(await consume(w)).toBe('applied');
  expect(sent(w)).toEqual(['host_event_changed>ph1']);
});

it('refuses too many recipients and bad IDs', async () => {
  const w = new World();
  w.hosts = Array.from({ length: 101 }, (_, i) => `h${i}`);
  emit(w, 'event.changed', { path: EVENT_PATH });
  expect(await consume(w)).toBe('malformed');
  await expect(consumeDomainEvent(deps(w), 'a/b', 'ev1')).rejects.toThrow('organization');
  await expect(consumeDomainEvent(deps(w), ORG, 'a/b')).rejects.toThrow('event');
});

it('does not send a duplicate when a person is both host and admin', async () => {
  const w = new World();
  w.hosts = ['ph1', 'ph1'];
  emit(w, 'event.changed', { path: EVENT_PATH });
  expect(await consume(w)).toBe('applied');
  expect(sent(w)).toEqual(['host_event_changed>ph1']);
});

it('passes on an error from the consumer mark that is not "already processed"', async () => {
  const w = new World();
  emit(w, 'event.changed', { path: EVENT_PATH });
  let reads = 0;
  const run: World['run'] = (fn) =>
    w.store.run((tx) =>
      fn({
        ...tx,
        get: <T>(p: string) =>
          p.includes('domainEvents') && ++reads > 1
            ? Promise.resolve(undefined as T | undefined)
            : tx.get<T>(p),
        set: tx.set.bind(tx),
        create: tx.create.bind(tx),
        delete: tx.delete.bind(tx),
      }),
    );
  await expect(consumeDomainEvent({ ...deps(w), run }, ORG, 'ev1')).rejects.toThrow(
    'does not exist',
  );
});
