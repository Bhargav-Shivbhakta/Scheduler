import { expect, it } from 'vitest';
import { payloadOf } from './catalog.fakes';
import { consumeDomainEvent } from './consumer';
import { ORG, SLOT_PATH, World } from './testing.ports.fakes';

const deps = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  directory: w.directory,
  log: w.log,
});
const emit = (w: World, type: string, payload: unknown, id: string) =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });
const consume = (w: World, id: string) => consumeDomainEvent(deps(w), ORG, id);
const sent = (w: World) =>
  w
    .outbox()
    .map((m) => `${m.kind}>${m.recipientId}`)
    .sort();
const CONTESTED = payloadOf('attendance.contested');

it('[R-NOT-021] removing a person also deletes their calendar link and its hash record', async () => {
  const w = new World();
  w.store.seed(`orgs/${ORG}/people/pw1/feed/current`, { hash: 'abc123' });
  w.store.seed(`orgs/${ORG}/calendarFeeds/abc123`, { pid: 'pw1' });
  emit(w, 'person.removed', { personId: 'pw1', orgId: ORG }, 'r');
  expect(await consume(w, 'r')).toBe('applied');
  expect(w.store.paths(`orgs/${ORG}/calendarFeeds/`)).toEqual([]);
  expect(w.store.paths(`orgs/${ORG}/people/pw1/feed/`)).toEqual([]);
  w.store.seed(`orgs/${ORG}/people/pw1/feed/current`, { hash: 7 });
  emit(w, 'person.removed', { personId: 'pw1', orgId: ORG }, 'r2');
  expect(await consume(w, 'r2')).toBe('malformed');
});

it('[R-NOT-023] a contest with too many admins is dead-lettered, not guessed', async () => {
  const w = new World();
  w.admins = Array.from({ length: 101 }, (_, i) => `pa${i}`);
  emit(w, 'attendance.contested', CONTESTED, 'c');
  expect(await consume(w, 'c')).toBe('malformed');
  expect(w.outbox()).toEqual([]);
});

it('[R-NOT-031] a roster removal re-offers the freed slot and tells the hosts', async () => {
  const w = new World();
  const at = { path: SLOT_PATH, personId: 'pw1', unitId: 'u1', reason: 'roster_removal' };
  emit(w, 'slot.unassigned', at, 'u');
  expect(await consume(w, 'u')).toBe('applied');
  expect(sent(w)).toEqual(['host_slot_reopened>ph1', 'shift_released>pw1']);
  expect(w.store.paths(`orgs/${ORG}/notificationJobs/`)).toHaveLength(1);
});

it('[R-NOT-034] the removal notice carries the term of the event, or "current" when it names none or a bad one', async () => {
  const w = new World();
  const base = { personId: 'pw1', unitId: 'u1', active: false };
  const terms: unknown[] = ['t1', undefined, 'bad term!'];
  for (const [i, termId] of terms.entries())
    emit(w, 'membership.changed', { ...base, termId }, `m${i}`);
  for (const i of [0, 1, 2]) await consume(w, `m${i}`);
  const used = w.outbox().map((m) => m.data['termId']);
  expect(used).toEqual(expect.arrayContaining(['t1', 'current']));
});
