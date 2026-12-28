import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { payloadOf } from './catalog.fakes';
import { render } from './render';
import { sendOnce } from './sender.fakes';
import { CONFIG, ORG, World, member } from './testing.ports.fakes';
import { SLOTS } from './testing.slots.fakes';
import type { OutboxDoc } from './types';

const deps = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  directory: w.directory,
  log: w.log,
});
const emit = (w: World, id: string, type: string, payload: unknown) =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });
const consume = (w: World, id: string) => consumeDomainEvent(deps(w), ORG, id);
const sent = (w: World) =>
  w
    .outbox()
    .map((m) => `${m.kind}>${m.recipientId}`)
    .sort();

it('[R-CHK-046] without the push line in the copy, the push title is the fixed one', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.windowOpened', payloadOf('attendance.windowOpened'));
  await consume(w, 'a');
  const copy = { ...CONFIG.copy };
  delete copy['checkin_open.push'];
  const r = render({ doc: w.outbox()[0] as OutboxDoc, config: { ...CONFIG, copy }, slots: SLOTS });
  expect(r.pushTitle).not.toMatch(/CS 160/);
  expect(r.pushTitle.length).toBeGreaterThan(0);
});

it('[R-CHK-046] plain copy with no slots at all still renders the push title', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.windowOpened', payloadOf('attendance.windowOpened'));
  await consume(w, 'a');
  const copy = Object.fromEntries(Object.keys(CONFIG.copy ?? {}).map((k) => [k, 'Plain.']));
  const doc = w.outbox()[0] as OutboxDoc;
  expect(render({ doc, config: { ...CONFIG, copy } }).pushTitle).toBe('Plain.');
});

it('[R-CHK-047] the notice is held until 15 seconds after the confirmation, not after it was consumed', async () => {
  const w = new World();
  const confirmedAt = new Date(w.now().getTime() - 5_000).toISOString();
  const ev = payloadOf('attendance.checkedIn', { confirmationId: 'c1', confirmedAt });
  emit(w, 'a', 'attendance.checkedIn', ev);
  await consume(w, 'a');
  expect(w.outbox()[0]?.sendAfter).toBe(new Date(Date.parse(confirmedAt) + 15_000).toISOString());
});

it('[R-CHK-047] an undo consumed first still leaves nothing sent: the sender checks the confirmation stands', async () => {
  const w = new World();
  w.people.set('pw1', member());
  emit(w, 'b', 'attendance.confirmUndone', payloadOf('attendance.confirmUndone'));
  await consume(w, 'b');
  emit(w, 'a', 'attendance.checkedIn', payloadOf('attendance.checkedIn', { confirmationId: 'c1' }));
  await consume(w, 'a');
  w.stands = false;
  w.clock += 60_000;
  expect(await sendOnce(w)).toMatchObject({ sent: 0, suppressed: 1 });
  expect(w.emails).toHaveLength(0);
  expect(w.pushes).toHaveLength(0);
});

it('[R-CHK-041] a late-mark request reminds the coordinators and escalates when overdue, like a no-show contest', async () => {
  const w = new World();
  const decideBy = new Date(w.now().getTime() + 7 * 86_400_000).toISOString();
  emit(w, 'a', 'attendance.lateContested', payloadOf('attendance.lateContested', { decideBy }));
  expect(await consume(w, 'a')).toBe('applied');
  const kinds = w.outbox().map((m) => m.kind);
  expect(kinds).toEqual(
    expect.arrayContaining([
      'contest_opened',
      'contest_decide_by',
      'contest_escalated',
      'contest_overdue',
    ]),
  );
});

it('[R-CHK-041] a rejected late-mark request tells the worker and takes back the reminders', async () => {
  const w = new World();
  const decideBy = new Date(w.now().getTime() + 7 * 86_400_000).toISOString();
  emit(w, 'a', 'attendance.lateContested', payloadOf('attendance.lateContested', { decideBy }));
  await consume(w, 'a');
  emit(w, 'b', 'attendance.lateRejected', payloadOf('attendance.lateRejected'));
  await consume(w, 'b');
  expect(sent(w)).toContain('late_rejected>pw1');
  expect(w.outbox().filter((m) => m.kind === 'contest_overdue')[0]?.status).toBe('cancelled');
  const r = render({
    doc: w.outbox().find((m) => m.kind === 'late_rejected') as OutboxDoc,
    config: CONFIG,
    slots: SLOTS,
  });
  expect(r.text).toMatch(/Notice late_rejected/);
});

it('[R-CHK-049] a reversed "absent" outcome tells the original that they are shown as covered', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.walkInAmended', payloadOf('attendance.walkInAmended'));
  expect(await consume(w, 'a')).toBe('applied');
  expect(sent(w)).toEqual(['walkin_amended_original>pw1']);
});

it('[R-CHK-047] a coordinator confirmation (no confirmation id) is sent once, keyed by its event, and withheld when it no longer stands', async () => {
  const w = new World();
  w.people.set('pw1', member());
  emit(
    w,
    'a',
    'attendance.checkedIn',
    payloadOf('attendance.checkedIn', { method: 'admin_confirm' }),
  );
  await consume(w, 'a');
  const doc = w.outbox()[0] as OutboxDoc;
  expect(doc.kind).toBe('checkin_by_host');
  expect(doc.data['confirmationId']).toBe(doc.eventId);
  w.stands = false;
  w.clock += 60_000;
  expect(await sendOnce(w)).toMatchObject({ sent: 0, suppressed: 1 });
});

it('[R-CHK-041] a rejection notice is held while the privacy contact is unset: queued, an ops alert, nothing sent', async () => {
  const w = new World();
  w.people.set('pw1', member());
  emit(w, 'a', 'attendance.lateRejected', payloadOf('attendance.lateRejected'));
  await consume(w, 'a');
  w.held = true;
  w.clock += 60_000;
  expect(await sendOnce(w)).toMatchObject({ sent: 0 });
  expect(w.emails).toHaveLength(0);
  expect(w.pushes).toHaveLength(0);
  expect(w.outbox().find((m) => m.kind === 'late_rejected')?.status).toBe('queued');
  expect(w.logs.map(([m]) => m)).toContain(
    'ops alert: notice held, a deployment setting is missing',
  );
  w.held = false;
  w.clock += 2 * 60 * 60_000;
  expect(await sendOnce(w)).toMatchObject({ sent: 1 });
});

it('[R-EXM-044] a walk-in who has not given their own "not enrolled" yes is asked to, once per request', async () => {
  const w = new World();
  const ev = payloadOf('attendance.walkInNeedsConfirmation', { personId: 'pw2' });
  emit(w, 'a', 'attendance.walkInNeedsConfirmation', ev);
  expect(await consume(w, 'a')).toBe('applied');
  emit(w, 'b', 'attendance.walkInNeedsConfirmation', ev);
  await consume(w, 'b');
  expect(sent(w)).toEqual(['walkin_confirm_needed>pw2']);
  expect(w.outbox()[0]?.data['expiresAt']).toBe(ev['expiresAt']);
});
