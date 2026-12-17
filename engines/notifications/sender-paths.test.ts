import { expect, it } from 'vitest';
import { doc, MINUTE, queue, sendOnce } from './sender.fakes';
import { runSender } from './sender';
import { ADDRESS, member, ORG, START, TOKEN, World } from './testing.ports.fakes';
import { updatePrefs } from './prefs';
import { devicePathOf } from './paths';

const prefs = (over: object) => ({
  push: true,
  email: true,
  quietHours: null,
  mutedKinds: [],
  digest: 'weekly',
  ...over,
});
const set = (w: World, over: object) =>
  w.run((tx) =>
    updatePrefs({ orgId: ORG, pid: 'pw1', oa: false, units: {} }, prefs(over) as never, tx, w),
  );

it('[R-NOT-009] a muted kind is suppressed and never sent', async () => {
  const w = new World();
  const path = await queue(w, 'slots_open', { data: { path: `orgs/${ORG}/units/u1/events/e1` } });
  await set(w, { mutedKinds: ['slots_open'] });
  expect(await sendOnce(w)).toMatchObject({ suppressed: 1, sent: 0 });
  expect(doc(w, path)).toMatchObject({ status: 'suppressed', skipped: ['push', 'email'] });
  expect(w.emails.length + w.pushes.length).toBe(0);
});

it('[R-NOT-009] an urgent alert is sent even to a person who muted everything they can', async () => {
  const w = new World();
  await queue(w);
  await set(w, { push: false, email: false, mutedKinds: ['slots_open', 'slot_claimed'] });
  await sendOnce(w);
  expect(w.emails).toHaveLength(1);
  expect(w.pushes).toHaveLength(0);
});

it('[R-NOT-021] suppresses a message for a recipient who is no longer a member (Legal N10-2)', async () => {
  const w = new World();
  const path = await queue(w);
  w.people.set('pw1', member({ member: false }));
  await sendOnce(w);
  expect(doc(w, path).status).toBe('suppressed');
  expect(w.emails.length + w.pushes.length).toBe(0);
  expect(w.store.paths(`orgs/${ORG}/domainEvents/`)).toEqual([]);
});

it('[R-NOT-021] still sends the removal notice and own released-shift notices to a former member, by email to the saved address only', async () => {
  const w = new World();
  const gone = member({ member: false, pushTokens: [] });
  w.people.set('pw1', gone);
  const emailSnapshot = ADDRESS;
  await queue(w, 'removal_notice', {
    data: { unitId: 'u1', endedOn: '2027-03-01', termId: 'current', source: 'sr1' },
    emailSnapshot,
  });
  await queue(w, 'shift_released', {
    data: { path: 'orgs/orgA/units/u1/events/e1', item: 'dropped' },
    emailSnapshot,
  });
  expect(await sendOnce(w)).toMatchObject({ sent: 2 });
  expect(w.emails.map((e) => e.to)).toEqual([ADDRESS, ADDRESS]);
  expect(w.pushes).toHaveLength(0);
});

it('[R-NOT-044] a released shift sent to a former member names the shift, unless the removal notice already lists it', async () => {
  const w = new World();
  w.people.set('pw1', member({ member: false, pushTokens: [] }));
  const data = (item: string) => ({ path: 'orgs/orgA/units/u1/events/e1/slots/s1', item });
  await queue(w, 'shift_released', { data: data('dropped'), emailSnapshot: ADDRESS });
  await queue(w, 'shift_released', {
    eventId: 'ev2',
    data: data('roster_removal'),
    emailSnapshot: ADDRESS,
  });
  expect(await sendOnce(w)).toMatchObject({ sent: 2 });
  const line = 'Shift released: CS 160, Wed, Mar 10, 10:00 AM to 11:00 AM.';
  const mails = w.emails.map((e) => e.text.includes(line));
  expect(mails.filter(Boolean)).toHaveLength(1);
  expect(w.emails.every((e) => e.subject === 'You have an update about your shifts')).toBe(true);
});

it('[R-NOT-044] a former member whose shift facts cannot be read gets no half-filled notice', async () => {
  const w = new World();
  w.people.set('pw1', member({ member: false, pushTokens: [] }));
  const data = { path: 'orgs/orgA/units/u1/events/e1/slots/s1', item: 'dropped' };
  const path = await queue(w, 'shift_released', { data, emailSnapshot: ADDRESS });
  w.slots = { ...w.slots, course: undefined as never };
  expect(await sendOnce(w)).toMatchObject({ sent: 0 });
  expect(w.emails).toHaveLength(0);
  expect(doc(w, path).status).toBe('queued'); // retried later, never sent with a gap
});

it('[R-NOT-021] sends nothing to a former member when no address was saved with the notice', async () => {
  const w = new World();
  w.people.set('pw1', member({ member: false }));
  await queue(w, 'removal_notice', {
    data: { unitId: 'u1', endedOn: '2027-03-01', termId: 'current', source: 'sr1' },
  });
  expect(await sendOnce(w)).toMatchObject({ due: 1, sent: 0 });
  expect(w.emails).toHaveLength(0);
});

it('never sends to a person with no address on record', async () => {
  const w = new World();
  w.people.set('pw1', member({ email: null, pushTokens: [] }));
  const path = await queue(w);
  await sendOnce(w);
  expect(doc(w, path).status).toBe('suppressed');
});

it('suppresses a staffing message when the slot facts are gone', async () => {
  const w = new World();
  const path = await queue(w);
  w.staffing = undefined;
  await sendOnce(w);
  expect(doc(w, path).status).toBe('suppressed');
  expect(w.emails).toHaveLength(0);
});

it('[R-NOT-022] holds the email and the push of a competitive alert to the end of quiet hours, then sends both', async () => {
  const w = new World();
  w.clock = Date.UTC(2027, 2, 9, 8, 0, 30);
  const path = await queue(w, 'unfilled_72');
  await sendOnce(w);
  expect(doc(w, path)).toMatchObject({ status: 'queued', delivered: [], attempts: 0 });
  expect(w.emails).toHaveLength(0);
  expect(doc(w, path).sendAfter).toBe('2027-03-09T15:00:00.000Z');
  expect(await sendOnce(w)).toMatchObject({ due: 0 });
  w.clock = Date.parse('2027-03-09T15:00:00.000Z');
  await sendOnce(w);
  expect(doc(w, path)).toMatchObject({ status: 'sent', delivered: ['email', 'push'] });
  expect(w.emails).toHaveLength(1);
  expect(w.pushes).toHaveLength(1);
});

it('does not hold a competitive push when the shift starts within 24 hours', async () => {
  const w = new World();
  w.clock = START - 3 * 3_600_000 - 8 * 3_600_000;
  const startsAt = new Date(START).toISOString();
  const path = await queue(w, 'unfilled_72', { startsAt });
  w.clock = Date.UTC(2027, 2, 10, 8, 0);
  await sendOnce(w);
  expect(doc(w, path).status).toBe('sent');
});

it('does not send a message before its send time', async () => {
  const w = new World();
  const later = new Date(w.clock + 10 * MINUTE).toISOString();
  await queue(w, 'unfilled_72', { sendAfter: later });
  expect(await sendOnce(w)).toMatchObject({ due: 0 });
});

const registered = (w: World) =>
  w.store.seed(devicePathOf(ORG, 'pw1', 'd1'), { token: TOKEN, registeredAt: 'x', expiresAt: 'z' });

it('forgets a device token the push service calls dead, keeps the message sent, and logs no token', async () => {
  const w = new World();
  registered(w);
  w.deadTokens.add(TOKEN);
  await queue(w);
  expect(await sendOnce(w)).toMatchObject({ sent: 1 });
  expect(w.store.paths(`orgs/${ORG}/people/pw1/devices/`)).toEqual([]);
  expect(JSON.stringify(w.logs)).not.toContain(TOKEN);
});

it('logs a fixed line, and still settles the message, when the dead token cannot be forgotten', async () => {
  const w = new World();
  registered(w);
  w.deadTokens.add(TOKEN);
  await queue(w);
  const deps = w.sender();
  const run: typeof deps.run = (fn) =>
    w.run((tx) =>
      fn({
        get: (p) => (p.includes('/devices/') ? Promise.reject(new Error('down')) : tx.get(p)),
        set: (p, d) => tx.set(p, d),
        create: (p, d) => tx.create(p, d),
        delete: (p) => tx.delete(p),
      }),
    );
  expect(await runSender({ ...deps, run })).toMatchObject({ sent: 1 });
  expect(w.logs).toContainEqual(['device cleanup failed', { kind: 'push' }]);
});
