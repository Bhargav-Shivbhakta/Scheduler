import { expect, it } from 'vitest';
import { payloadOf } from './catalog.fakes';
import { consumeDomainEvent } from './consumer';
import { ORG, World } from './testing.ports.fakes';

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

/** Every way a membership changes: none of them is a removal notice by itself (Legal L10-10). */
const GRANTS: readonly (readonly [string, Record<string, unknown>])[] = [
  ['a host is imported', { role: 'host', roles: ['host'], previousRoles: [], active: true }],
  ['a unit admin is granted', { roles: ['unit_admin'], previousRoles: [], active: true }],
  [
    'an admin gains a role',
    { roles: ['unit_admin', 'host'], previousRoles: ['unit_admin'], active: true },
  ],
  ['a worker is added', { roles: ['worker'], previousRoles: [], active: true }],
  ['the worker role is lost', { roles: ['host'], previousRoles: ['worker', 'host'], active: true }],
  [
    'it is lost while still an admin',
    { roles: ['unit_admin'], previousRoles: ['worker', 'unit_admin'], active: true },
  ],
  ['the membership is closed', { roles: [], previousRoles: ['worker'], active: false }],
];

it('[R-NOT-023] no membership change sends a removal notice on its own, for any grant or loss', async () => {
  const w = new World();
  for (const [i, [, over]] of GRANTS.entries())
    emit(w, 'membership.changed', payloadOf('membership.changed', over), `m${i}`);
  for (const [i, [what]] of GRANTS.entries())
    expect(await consume(w, `m${i}`), what).toBe('ignored');
  expect(w.outbox()).toEqual([]);
});

const RELEASED = payloadOf('person.shiftsReleased');

it('[R-NOT-023] the removal notice goes to the person from the shifts-released event, once, with the term and source', async () => {
  const w = new World();
  emit(w, 'person.shiftsReleased', RELEASED, 'sr1');
  expect(await consume(w, 'sr1')).toBe('applied');
  expect(await consume(w, 'sr1')).toBe('duplicate');
  const [m] = w.outbox();
  expect(w.outbox()).toHaveLength(1);
  expect(m).toMatchObject({ kind: 'removal_notice', recipientId: 'pw1', eventId: 'sr1' });
  expect(m?.data).toMatchObject({ unitId: 'u1', termId: 't1', source: 'sr1' });
  expect(m?.data['endedOn']).toBe(w.now().toISOString());
});

it('[R-NOT-023] a shifts-released event with no usable term is dead-lettered, never sent half-filled', async () => {
  const w = new World();
  emit(w, 'person.shiftsReleased', { ...RELEASED, termId: 7 }, 'bad');
  expect(await consume(w, 'bad')).toBe('malformed');
  expect(w.outbox()).toEqual([]);
});

it('[R-NOT-051] a shifts-released event from an access end sends the access_ended notice, never the removal notice', async () => {
  const w = new World();
  emit(w, 'person.shiftsReleased', { ...RELEASED, reason: 'access_ended' }, 'sr2');
  expect(await consume(w, 'sr2')).toBe('applied');
  const [m] = w.outbox();
  expect(w.outbox()).toHaveLength(1);
  expect(m).toMatchObject({ kind: 'access_ended', recipientId: 'pw1', eventId: 'sr2' });
  expect(m?.data).toEqual({ unitId: 'u1' });
});

it('[R-NOT-051] any other reason value is not read as an access end', async () => {
  const w = new World();
  emit(w, 'person.shiftsReleased', { ...RELEASED, reason: 'roster_removal' }, 'sr3');
  await consume(w, 'sr3');
  expect(w.outbox().map((m) => m.kind)).toEqual(['removal_notice']);
});

it('[R-PRV-034] a trial org sends no access_ended notice when the close job releases shifts at the trial end, and an ordinary org still does', async () => {
  const w = new World();
  w.store.seed(`orgs/${ORG}`, { kind: 'trial' });
  emit(w, 'person.shiftsReleased', { ...RELEASED, reason: 'access_ended' }, 'sr4');
  expect(await consume(w, 'sr4')).toBe('applied');
  expect(w.outbox()).toEqual([]);
  const live = new World();
  live.store.seed(`orgs/${ORG}`, { kind: 'live' });
  emit(live, 'person.shiftsReleased', { ...RELEASED, reason: 'access_ended' }, 'sr5');
  await consume(live, 'sr5');
  expect(live.outbox().map((m) => m.kind)).toEqual(['access_ended']);
});
