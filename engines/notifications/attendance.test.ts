import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { devicePathOf } from './paths';
import { render, NO_CHECKIN_NOTE, PERSONAL_BODY, PERSONAL_TITLE } from './render';
import { TEMPLATES } from './templates';
import { CONFIG, EVENT_PATH, ORG, SLOT_PATH, World } from './testing.ports.fakes';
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
  emit(w, 'attendance.checkedIn', { path: SLOT_PATH, personId: 'pw1', method: 'host' }, 'a');
  emit(w, 'attendance.checkedIn', { path: SLOT_PATH, personId: 'pw1', method: 'code' }, 'b');
  expect(await consumeDomainEvent(deps(w), ORG, 'a')).toBe('applied');
  expect(await consumeDomainEvent(deps(w), ORG, 'b')).toBe('applied');
  expect(sent(w)).toEqual(['checkin_by_host>pw1']);
});

it('[R-NOT-023] tells the person about a missing check-in, a decided contest, and the admins about the deadline', async () => {
  const w = new World();
  emit(w, 'attendance.noShow', { path: SLOT_PATH, personId: 'pw1' }, 'a');
  emit(w, 'contest.decided', { path: SLOT_PATH, personId: 'pw1' }, 'b');
  emit(w, 'contest.decideByReminder', { path: EVENT_PATH }, 'c');
  for (const id of ['a', 'b', 'c']) await consumeDomainEvent(deps(w), ORG, id);
  expect(sent(w)).toEqual([
    'contest_decide_by>pa1',
    'contest_decided>pw1',
    'no_checkin_recorded>pw1',
  ]);
  const reminder = w.outbox().find((m) => m.kind === 'contest_decide_by') as OutboxDoc;
  expect(JSON.stringify(reminder)).not.toContain('pw1');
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
    const r = render({ doc: personalDoc(kind), config: CONFIG, lines: ['Allocated: 10'] });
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
    });
    expect(`${r.pushTitle} ${r.pushBody} ${r.text}`).not.toMatch(
      /pw1|minutes|hours worked|worked 90/,
    );
  }
});

it('[R-NOT-020] the missing check-in notice says it neutrally below a content-free first line', () => {
  const r = render({ doc: personalDoc('no_checkin_recorded'), config: CONFIG });
  expect(r.text.split('\n')[0]).toBe(PERSONAL_BODY);
  expect(r.text).toContain(NO_CHECKIN_NOTE);
  expect(NO_CHECKIN_NOTE).toBe(
    'No check-in recorded. Your host can still confirm within 24 hours.',
  );
  expect(`${r.pushTitle} ${r.pushBody}`).not.toContain('check-in');
});

it('removing a person deletes their device records', async () => {
  const w = new World();
  for (const slot of ['d1', 'd3']) w.store.seed(devicePathOf(ORG, 'pw1', slot), { token: 'x' });
  emit(w, 'person.removed', { personId: 'pw1', orgId: ORG }, 'r');
  expect(await consumeDomainEvent(deps(w), ORG, 'r')).toBe('applied');
  expect(w.store.paths(`orgs/${ORG}/people/pw1/devices/`)).toEqual([]);
});
