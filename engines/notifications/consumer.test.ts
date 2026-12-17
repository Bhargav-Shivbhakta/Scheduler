import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { runFanOut } from './jobs';
import { EVENT_PATH, ORG, SLOT_PATH, START, World } from './testing.ports.fakes';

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
const fan = (w: World) =>
  runFanOut({
    now: w.now,
    newId: w.newId,
    run: w.run,
    jobs: w.jobs,
    audience: w.audience,
    log: w.log,
  });
const sent = (w: World) =>
  w
    .outbox()
    .map((m) => `${m.kind}>${m.recipientId}`)
    .sort();

it('ignores an event that causes no message, and leaves no mark', async () => {
  const w = new World();
  emit(w, 'slot.claimed', { path: SLOT_PATH, personId: 'pw1' });
  expect(await consume(w)).toBe('ignored');
  expect(await consumeDomainEvent(deps(w), ORG, 'missing')).toBe('ignored');
  expect(w.store.paths(`orgs/${ORG}/consumerMarks/`)).toEqual([]);
});

it('[R-NOT-015] handles an event once: a second delivery changes nothing', async () => {
  const w = new World();
  emit(w, 'slot.moved', { path: SLOT_PATH, personId: 'pw1' });
  expect(await consume(w)).toBe('applied');
  expect(await consume(w)).toBe('duplicate');
  expect(sent(w)).toEqual(['shift_changed>pw1']);
  expect(w.store.paths(`orgs/${ORG}/consumerMarks/`)).toHaveLength(1);
});

it('[R-NOT-003] [R-CLM-001] a locked event opens slots to eligible workers only, not host or admin', async () => {
  const w = new World();
  emit(w, 'event.locked', { path: EVENT_PATH, unitId: 'u1' });
  await consume(w);
  await fan(w);
  expect(sent(w)).toEqual(['slots_open>pw1', 'slots_open>pw2', 'slots_open>pw3']);
  expect(w.outbox()[0]?.startsAt).toBe(new Date(START).toISOString());
});

it('a drop reopens the slot for eligible workers, tells the host briefly and the dropper', async () => {
  const w = new World();
  emit(w, 'slot.released', { path: SLOT_PATH, personId: 'pw9', reason: 'dropped' });
  await consume(w);
  await fan(w);
  expect(sent(w)).toEqual([
    'host_slot_reopened>ph1',
    'shift_released>pw9',
    'slot_reopened>pw1',
    'slot_reopened>pw2',
    'slot_reopened>pw3',
  ]);
  const host = w.outbox().find((m) => m.kind === 'host_slot_reopened');
  expect(JSON.stringify(host)).not.toContain('pw9');
});

it('an admin release tells the person the fixed reason, or "other" for anything else', async () => {
  const w = new World();
  emit(w, 'slot.unassigned', { path: SLOT_PATH, personId: 'pw1', reason: 'time_conflict' }, 'a');
  emit(
    w,
    'slot.unassigned',
    { path: SLOT_PATH, personId: 'pw2', reason: 'Ada Lovelace had a cold' },
    'b',
  );
  emit(w, 'slot.unassigned', { path: SLOT_PATH, personId: 'pw3' }, 'c');
  for (const id of ['a', 'b', 'c']) await consume(w, id);
  const released = w.outbox().filter((m) => m.kind === 'shift_released');
  expect(released.map((m) => m.data['item'])).toEqual(['time_conflict', 'other', 'other']);
});

it('allocation changes and review items go to the right people with IDs only', async () => {
  const w = new World();
  emit(
    w,
    'ledger.allocationChanged',
    { personId: 'pw1', unitId: 'u1', weekKey: '2027-W10', allocatedMinutes: 600 },
    'a',
  );
  emit(w, 'ledger.restoreSkipped', { personId: 'pw1', unitId: 'u1', weekKey: '2027-W10' }, 'b');
  emit(w, 'ledger.overSoftLimit', { personId: 'pw1', unitId: 'u1' }, 'c');
  emit(w, 'booking.changeKeptCheckedIn', { path: SLOT_PATH, personId: 'pw1' }, 'd');
  for (const id of ['a', 'b', 'c', 'd']) await consume(w, id);
  expect(sent(w)).toEqual([
    'allocation_changed>pw1',
    'review_kept_checked_in>pa1',
    'review_over_soft_limit>pa1',
    'review_restore_skipped>pa1',
  ]);
  const all = JSON.stringify(w.outbox().map((m) => m.data));
  expect(all).not.toMatch(/pw1|600|minutes/);
});

it('tells a person who lost the worker role or the unit, without a reason, and nobody else', async () => {
  const w = new World();
  const base = { orgId: ORG, unitId: 'u1', personId: 'pw1' };
  emit(w, 'membership.changed', { ...base, role: 'host', roles: ['host'], active: true }, 'a');
  emit(w, 'membership.changed', { ...base, roles: ['worker'], active: true }, 'b');
  emit(w, 'membership.changed', { ...base, roles: ['worker'], active: false }, 'c');
  emit(w, 'membership.changed', { ...base, active: true }, 'd');
  for (const id of ['a', 'b', 'c', 'd']) await consume(w, id);
  expect(w.outbox().map((m) => `${m.eventId}:${m.kind}`)).toEqual([
    'a:removal_notice',
    'c:removal_notice',
  ]);
});
