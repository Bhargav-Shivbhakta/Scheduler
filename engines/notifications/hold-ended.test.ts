import { expect, it } from 'vitest';
import { payloadOf } from './catalog.fakes';
import { jobsOf, emitEvent } from './drive.fakes';
import { EVENT_PATH, member, ORG, SLOT_PATH, World } from './testing.ports.fakes';

const jobs = (w: World) => w.store.paths(`orgs/${ORG}/notificationJobs/`);
const kinds = (w: World) => w.outbox().map((m) => m.kind);

function world() {
  const w = new World();
  w.workers = ['pw1', 'pw2', 'pw3'];
  for (const p of w.workers) w.people.set(p, member());
  return w;
}

it('[R-NOT-040] a slot whose hold ended is re-offered to the eligible workers only, once, and no host is told', async () => {
  const w = world();
  const j = jobsOf(w);
  emitEvent(w, 'h1', 'slot.holdEnded', payloadOf('slot.holdEnded'));
  expect(await j.consume('h1')).toBe('applied');
  expect(await j.consume('h1')).toBe('duplicate');
  expect(jobs(w)).toEqual([`orgs/${ORG}/notificationJobs/h1_slot_reopened`]);
  expect(w.outbox()).toEqual([]); // nothing to a host, now or later
  await j.fanOut();
  expect(kinds(w)).toEqual(['slot_reopened', 'slot_reopened', 'slot_reopened']);
  expect(
    w
      .outbox()
      .map((m) => m.recipientId)
      .sort(),
  ).toEqual(['pw1', 'pw2', 'pw3']);
  expect(w.outbox().every((m) => m.data['path'] === SLOT_PATH)).toBe(true);
  // The same shuffle and one shared release time as every competitive fan-out (R-NOT-026).
  const job = w.store.at<{ releasedAt?: string }>(jobs(w)[0] as string);
  expect(job?.releasedAt).toBe(new Date(w.clock + 30_000).toISOString());
  expect(w.outbox().every((m) => m.gate === 'h1_slot_reopened')).toBe(true);
  expect(kinds(w)).not.toContain('host_slot_reopened');
});

it('[R-NOT-040] a hold that did not end in an open slot offers nothing, and a payload that is not understood is dead-lettered', async () => {
  const w = world();
  const j = jobsOf(w);
  emitEvent(w, 'a', 'slot.holdEnded', payloadOf('slot.holdEnded', { state: 'assigned' }));
  emitEvent(w, 'b', 'slot.holdEnded', payloadOf('slot.holdEnded', { reason: undefined }));
  emitEvent(w, 'c', 'slot.holdEnded', payloadOf('slot.holdEnded', { path: 'orgs/x' }));
  expect(await j.consume('a')).toBe('applied');
  expect(await j.consume('b')).toBe('malformed');
  expect(await j.consume('c')).toBe('malformed');
  expect(jobs(w)).toEqual([]);
  expect(w.outbox()).toEqual([]);
});

it('[R-NOT-040] slot.reopened stays the event-level re-offer: one job per event version, no host notice', async () => {
  const w = world();
  const j = jobsOf(w);
  emitEvent(w, 'r1', 'slot.reopened', payloadOf('slot.reopened', { path: EVENT_PATH, version: 4 }));
  emitEvent(w, 'r2', 'slot.reopened', payloadOf('slot.reopened', { path: EVENT_PATH, version: 4 }));
  emitEvent(w, 'r3', 'slot.reopened', payloadOf('slot.reopened', { path: EVENT_PATH, version: 5 }));
  for (const id of ['r1', 'r2', 'r3']) await j.consume(id);
  expect(jobs(w)).toEqual([
    `orgs/${ORG}/notificationJobs/e1_v4_slot_reopened`,
    `orgs/${ORG}/notificationJobs/e1_v5_slot_reopened`,
  ]);
  await j.fanOut();
  expect(new Set(kinds(w))).toEqual(new Set(['slot_reopened']));
});

it('[R-NOT-045] an unreadable list of released shifts is dead-lettered with an ops alert; an empty list is a real "none"', async () => {
  const w = world();
  const j = jobsOf(w);
  const good = payloadOf('person.shiftsReleased', { startsAt: [] });
  emitEvent(w, 'ok', 'person.shiftsReleased', good);
  emitEvent(w, 'x1', 'person.shiftsReleased', { ...good, startsAt: undefined });
  emitEvent(w, 'x2', 'person.shiftsReleased', { ...good, startsAt: 'soon' });
  emitEvent(w, 'x3', 'person.shiftsReleased', {
    ...good,
    startsAt: ['2027-03-12T18:00:00.000Z', 7],
  });
  expect(await j.consume('ok')).toBe('applied');
  for (const id of ['x1', 'x2', 'x3']) expect(await j.consume(id)).toBe('malformed');
  expect(kinds(w)).toEqual(['removal_notice']);
  expect(w.store.at(`orgs/${ORG}/deadLetters/x1`)).toMatchObject({ reason: 'RECORD_INVALID' });
  expect(w.logs.filter(([m]) => m.startsWith('ops alert'))).toHaveLength(3);
});
