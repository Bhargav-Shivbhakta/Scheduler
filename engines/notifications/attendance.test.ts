import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { devicePathOf } from './paths';
import { payloadOf } from './catalog.fakes';
import { render, PERSONAL_BODY, PERSONAL_TITLE } from './render';
import { TEMPLATES } from './templates';
import { SLOTS, CONFIG, EVENT_PATH, ORG, SLOT_PATH, World } from './testing.ports.fakes';
import { updatePrefs } from './prefs';
import type { OutboxDoc } from './types';

const deps = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  directory: w.directory,
  log: (m: string, d: object) => void w.logs.push([m, d]),
});
const emit = (w: World, type: string, payload: unknown, id: string) =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });
const sent = (w: World) =>
  w
    .outbox()
    .map((m) => `${m.kind}>${m.recipientId}`)
    .sort();

it('[R-NOT-023] tells the person when a host records their check-in, and not when they checked in themselves', async () => {
  const w = new World();
  emit(w, 'attendance.checkedIn', payloadOf('attendance.checkedIn'), 'a');
  emit(w, 'attendance.checkedIn', payloadOf('attendance.checkedIn', { method: 'code' }), 'b');
  expect(await consumeDomainEvent(deps(w), ORG, 'a')).toBe('applied');
  expect(await consumeDomainEvent(deps(w), ORG, 'b')).toBe('applied');
  expect(sent(w)).toEqual(['checkin_by_host>pw1']);
});

const NO_SHOW = payloadOf('attendance.noShow');
const CONTESTED = payloadOf('attendance.contested');
const consume = (w: World, id: string) => consumeDomainEvent(deps(w), ORG, id);
const queued = (w: World) => w.outbox().filter((m) => m.kind === 'contest_decide_by');

it('[R-NOT-023] tells the person about a missing check-in with both deadlines', async () => {
  const w = new World();
  emit(w, 'attendance.noShow', NO_SHOW, 'a');
  await consume(w, 'a');
  expect(sent(w)).toEqual(['no_checkin_recorded>pw1']);
  const [doc] = w.outbox();
  expect(doc?.data).toMatchObject({
    confirmUntil: NO_SHOW.confirmUntil,
    contestUntil: NO_SHOW.contestUntil,
  });
});

it('[R-NOT-023] a contest schedules one decide-by reminder for the unit admins, a day before, without naming the worker', async () => {
  const w = new World();
  emit(w, 'attendance.contested', CONTESTED, 'c');
  await consume(w, 'c');
  expect(sent(w)).toEqual(['contest_decide_by>pa1']);
  const [reminder] = queued(w);
  expect(reminder?.sendAfter).toBe('2027-03-19T20:00:00.000Z');
  expect(JSON.stringify(reminder)).not.toContain('pw1');
  emit(w, 'attendance.contested', CONTESTED, 'c2');
  await consume(w, 'c2');
  expect(queued(w)).toHaveLength(1);
});

it('[R-NOT-023] a correction tells the person the outcome and withdraws the reminder', async () => {
  const w = new World();
  emit(w, 'attendance.contested', CONTESTED, 'c');
  emit(w, 'attendance.corrected', payloadOf('attendance.corrected'), 'k');
  await consume(w, 'c');
  await consume(w, 'k');
  expect(queued(w)[0]?.status).toBe('cancelled');
  const decided = w.outbox().find((m) => m.kind === 'contest_decided');
  expect(decided?.recipientId).toBe('pw1');
  expect(decided?.data).toMatchObject({ outcome: 'present' });
});

it('[R-NOT-023] a malformed contest or re-offer is refused, not guessed', async () => {
  const w = new World();
  emit(w, 'attendance.contested', payloadOf('attendance.contested', { decideBy: 'soon' }), 'a');
  emit(w, 'slot.reopened', payloadOf('slot.reopened', { version: 'x' }), 'b');
  expect(await consume(w, 'a')).toBe('malformed');
  expect(await consume(w, 'b')).toBe('malformed');
  expect(w.store.at(`orgs/${ORG}/deadLetters/a`)).toBeDefined();
});

it('[R-NOT-023] re-offers every open slot of a change once, as one job per event version', async () => {
  const w = new World();
  emit(w, 'slot.reopened', payloadOf('slot.reopened', { path: `${EVENT_PATH}/slots/s1` }), 'a');
  emit(w, 'slot.reopened', payloadOf('slot.reopened', { path: `${EVENT_PATH}/slots/s2` }), 'b');
  await consume(w, 'a');
  await consume(w, 'b');
  expect(w.store.paths(`orgs/${ORG}/notificationJobs/`)).toHaveLength(1);
});

it('[R-NOT-023] every required notice, check-in notices included, refuses to be switched off', async () => {
  const w = new World();
  const required = Object.entries(TEMPLATES).filter(([, t]) => t.required);
  expect(required.map(([k]) => k)).toEqual(
    expect.arrayContaining([
      'checkin_by_host',
      'no_checkin_recorded',
      'contest_decided',
      'contest_decide_by',
      'host_event_changed',
      'overcap_decided',
      'allocation_changed',
      'removal_notice',
    ]),
  );
  for (const [kind, t] of required) {
    expect(t.mutable).toBe(false);
    const ctx = { orgId: ORG, pid: 'pw1', oa: false, units: {} };
    const input = {
      push: true,
      email: true,
      quietHours: null,
      mutedKinds: [kind],
      digest: 'weekly',
    };
    await expect(w.run((tx) => updatePrefs(ctx, input as never, tx, w))).rejects.toThrow(
      'cannot be switched off',
    );
  }
});

const personalDoc = (kind: string): OutboxDoc =>
  ({ kind, recipientId: 'pw1', data: { path: SLOT_PATH } }) as unknown as OutboxDoc;

it('[R-NOT-020] every template has a content class, and personal push and subjects carry no content', () => {
  for (const [kind, t] of Object.entries(TEMPLATES)) {
    expect(['staffing', 'personal', 'coordinator']).toContain(t.cls);
    if (t.cls !== 'personal') continue;
    const r = render({
      doc: personalDoc(kind),
      config: CONFIG,
      lines: ['Allocated: 10'],
      slots: SLOTS,
    });
    expect([r.pushTitle, r.pushBody, r.subject]).toEqual([
      PERSONAL_TITLE,
      PERSONAL_BODY,
      PERSONAL_TITLE,
    ]);
    expect(r.text.split('\n')[0]).toBe(PERSONAL_BODY);
  }
});

it('[R-NOT-020] notices to hosts and coordinators never name a worker or show hours', () => {
  for (const [kind, t] of Object.entries(TEMPLATES)) {
    if (t.cls !== 'coordinator') continue;
    const doc = { kind, recipientId: 'pa1', data: { path: EVENT_PATH, unitId: 'u1' } };
    const r = render({
      doc: doc as unknown as OutboxDoc,
      config: CONFIG,
      lines: ['pw1 worked 90'],
      slots: SLOTS,
    });
    expect(`${r.pushTitle} ${r.pushBody} ${r.text}`).not.toMatch(
      /pw1|minutes|hours worked|worked 90/,
    );
  }
});

const A1 =
  'No check-in was recorded for CS 160, Wed, Mar 10. If you were there, ask your host to mark you present by Thu, Mar 11, 11:00 AM, or ask for a correction by Wed, Mar 31, 10:00 AM. This is not a timesheet and does not replace any university process.';

it('[R-NOT-020] the missing check-in notice reads as Legal worded it (A-1), below a content-free first line', () => {
  const w = new World();
  const slots = {
    ...w.slots,
    confirmBy: 'Thu, Mar 11, 11:00 AM',
    contestBy: 'Wed, Mar 31, 10:00 AM',
  };
  const r = render({ doc: personalDoc('no_checkin_recorded'), config: CONFIG, slots });
  expect(r.text.split('\n')[0]).toBe(PERSONAL_BODY);
  expect(r.text).toContain(A1);
  expect(`${r.pushTitle} ${r.pushBody}`).not.toContain('check-in');
});

it('[R-NOT-020] a notice with a missing value fails closed, and the default removal sentence is generic', () => {
  expect(() => render({ doc: personalDoc('no_checkin_recorded'), config: CONFIG })).toThrow(
    'value',
  );
  const w = new World();
  const r = render({ doc: personalDoc('removal_notice'), config: CONFIG, slots: w.slots });
  expect(r.text).toContain(
    'Your access in Computer Science for Spring 2027 ended on Wed, Mar 10. Shifts released: Mar 12, Mar 19. If this is a mistake, contact your coordinator.',
  );
});

it('removing a person deletes their device records', async () => {
  const w = new World();
  for (const slot of ['d1', 'd3']) w.store.seed(devicePathOf(ORG, 'pw1', slot), { token: 'x' });
  emit(w, 'person.removed', { personId: 'pw1', orgId: ORG }, 'r');
  expect(await consumeDomainEvent(deps(w), ORG, 'r')).toBe('applied');
  expect(w.store.paths(`orgs/${ORG}/people/pw1/devices/`)).toEqual([]);
});
