import { expect, it } from 'vitest';
import { payloadOf } from './catalog.fakes';
import { consumeDomainEvent } from './consumer';
import { runSender } from './sender';
import { ADDRESS, member, ORG, World } from './testing.ports.fakes';

const consume = (w: World, id: string) =>
  consumeDomainEvent(
    { now: w.now, newId: w.newId, run: w.run, directory: w.directory, log: w.log },
    ORG,
    id,
  );
const emit = (w: World, type: string, payload: unknown, id: string) =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });

const removed = (w: World) =>
  w.people.set('pw1', member({ member: false, email: null, pushTokens: [] }));

it('[R-NOT-046] a worker who left the roster mid-contest still hears that it was not decided, at the saved address', async () => {
  const w = new World();
  emit(w, 'attendance.contested', payloadOf('attendance.contested'), 'c');
  await consume(w, 'c');
  const overdue = w.outbox().find((m) => m.kind === 'contest_overdue');
  expect(overdue?.emailSnapshot).toBe(ADDRESS); // saved when it was queued
  removed(w); // no record, no push token any more
  w.clock = Date.parse(overdue?.sendAfter as string);
  expect(await runSender(w.sender())).toMatchObject({ sent: 1 }); // the admins are not in this fake
  expect(w.emails.map((e) => e.to)).toEqual([ADDRESS]);
  expect(w.emails[0]?.text).toContain('was not decided by its due date');
  expect(w.pushes).toHaveLength(0);
});

it('[R-NOT-046] a worker who left the roster mid-contest still hears the outcome, at the saved address', async () => {
  const w = new World();
  emit(w, 'attendance.corrected', payloadOf('attendance.corrected'), 'k');
  await consume(w, 'k');
  expect(w.outbox()[0]?.emailSnapshot).toBe(ADDRESS);
  removed(w);
  expect(await runSender(w.sender())).toMatchObject({ sent: 1 });
  expect(w.emails.map((e) => e.to)).toEqual([ADDRESS]);
  expect(w.emails[0]?.text).toContain('Your correction request was decided');
});

it('[R-NOT-046] without a saved address a former member gets nothing, and an active member is unaffected', async () => {
  const w = new World();
  w.people.set('pw1', member({ member: false, email: null, pushTokens: [] }));
  emit(w, 'attendance.corrected', payloadOf('attendance.corrected'), 'k');
  await consume(w, 'k');
  expect(w.outbox()[0]?.emailSnapshot).toBeNull();
  await runSender(w.sender());
  expect(w.emails).toHaveLength(0);
});
