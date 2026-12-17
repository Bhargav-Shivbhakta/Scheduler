import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { payloadOf } from './catalog.fakes';
import { render } from './render';
import { CONFIG, EVENT_PATH, ORG, World } from './testing.ports.fakes';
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

it('[R-CHK-032] hosts hear that check-in opened, and the push shows the course and event', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.windowOpened', payloadOf('attendance.windowOpened'));
  expect(await consume(w, 'a')).toBe('applied');
  expect(sent(w)).toEqual(['checkin_open>ph1']);
  const doc = w.outbox()[0] as OutboxDoc;
  expect(doc.channels).toEqual(['push', 'email']);
  const r = render({ doc, config: CONFIG, slots: SLOTS });
  expect(r.pushTitle).toBe('Open for CS 160 final');
});

it('[R-CHK-034] [R-CHK-046] check-in not run tells hosts and unit admins once and names no worker', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.notRun', payloadOf('attendance.notRun'));
  await consume(w, 'a');
  await consume(w, 'a');
  expect(sent(w)).toEqual(['checkin_not_run_admin>pa1', 'checkin_not_run_host>ph1']);
  for (const doc of w.outbox()) {
    const r = render({ doc, config: CONFIG, slots: SLOTS });
    expect(JSON.stringify(r)).not.toMatch(/pw1|Ada/);
    expect(doc.data).not.toHaveProperty('personId');
  }
});

it('[R-CHK-047] a host confirmation notice waits 15 seconds, and an undo cancels it', async () => {
  const w = new World();
  const ev = payloadOf('attendance.checkedIn', { confirmationId: 'c1' });
  emit(w, 'a', 'attendance.checkedIn', ev);
  await consume(w, 'a');
  const [doc] = w.outbox();
  expect(doc?.sendAfter).toBe(new Date(w.now().getTime() + 15_000).toISOString());
  expect(doc?.eventId).toBe('c1');
  emit(w, 'b', 'attendance.confirmUndone', payloadOf('attendance.confirmUndone'));
  expect(await consume(w, 'b')).toBe('applied');
  expect(w.outbox()[0]?.status).toBe('cancelled');
});

it('[R-CHK-047] an undo after the notice was sent leaves it alone', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.checkedIn', payloadOf('attendance.checkedIn', { confirmationId: 'c1' }));
  await consume(w, 'a');
  const doc = w.outbox()[0] as OutboxDoc;
  w.store.seed(`orgs/${ORG}/outbox/c1_checkin_by_host_pw1`, { ...doc, status: 'sent' });
  emit(w, 'b', 'attendance.confirmUndone', payloadOf('attendance.confirmUndone'));
  await consume(w, 'b');
  expect(w.outbox()[0]?.status).toBe('sent');
});

it('[R-CHK-041] a cleared lateness mark tells the person', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.lateCleared', payloadOf('attendance.lateCleared'));
  await consume(w, 'a');
  expect(sent(w)).toEqual(['late_cleared>pw1']);
});

it('[R-CHK-039] a requested walk-in tells the original person and the coordinators, naming no walk-in', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.walkInRequested', payloadOf('attendance.walkInRequested'));
  await consume(w, 'a');
  expect(sent(w)).toEqual(['walkin_pending_original>pw1', 'walkin_to_decide>pa1']);
  expect(JSON.stringify(w.outbox())).not.toContain('pw2');
});

it('[R-CHK-043] a refused walk-in tells coordinators in general words only', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.walkInRefused', payloadOf('attendance.walkInRefused'));
  await consume(w, 'a');
  expect(sent(w)).toEqual(['walkin_refused_coordinator>pa1']);
  expect(w.outbox()[0]?.data).toEqual({ unitId: 'u1', path: EVENT_PATH });
});

const decided = (outcome: string, originalAbsent: boolean) =>
  payloadOf('attendance.walkInDecided', { outcome, originalAbsent });

it.each([
  ['approved', false, ['walkin_approved>pw2', 'walkin_covered_original>pw1']],
  ['approved', true, ['walkin_approved>pw2']],
  ['declined', false, ['walkin_declined>pw2', 'walkin_unresolved_original>pw1']],
  ['expired', true, ['walkin_expired>pw2', 'walkin_unresolved_original>pw1']],
] as const)(
  '[R-CHK-039] walk-in %s (original absent: %s) tells each person their own outcome',
  async (outcome, absent, want) => {
    const w = new World();
    emit(w, 'a', 'attendance.walkInDecided', decided(outcome, absent));
    await consume(w, 'a');
    expect(sent(w)).toEqual([...want].sort());
  },
);

it('[R-CHK-039] an unknown walk-in outcome is refused, not guessed', async () => {
  const w = new World();
  emit(w, 'a', 'attendance.walkInDecided', decided('maybe', false));
  expect(await consume(w, 'a')).toBe('malformed');
  expect(w.outbox()).toHaveLength(0);
});

it('[R-CHK-048] a correction that puts a week over the limit tells the coordinators and the person', async () => {
  const w = new World();
  emit(w, 'a', 'ledger.overLimitAfterCorrection', payloadOf('ledger.overLimitAfterCorrection'));
  await consume(w, 'a');
  expect(sent(w)).toEqual(['correction_over_limit_worker>pw1', 'review_correction_over_limit>pa1']);
  const admin = w.outbox().find((m) => m.recipientId === 'pa1') as OutboxDoc;
  expect(admin.data).toEqual({ unitId: 'u1' });
});

it('[R-CHK-046] a notice with no sentence from the use case fails closed', () => {
  const doc = {
    kind: 'late_cleared',
    recipientId: 'pw1',
    data: { path: EVENT_PATH },
  } as unknown as OutboxDoc;
  expect(() => render({ doc, config: { ...CONFIG, copy: {} }, slots: SLOTS })).toThrow();
});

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
