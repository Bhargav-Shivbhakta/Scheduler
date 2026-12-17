import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { emitEvent, jobsOf } from './drive.fakes';
import { updatePrefs } from './prefs';
import { PERSONAL_BODY, PERSONAL_TITLE } from './render';
import { EVENT_PATH, HOUR, member, ORG, SLOT_PATH, START, World } from './testing.ports.fakes';

const worker = () => {
  const w = new World();
  for (const p of ['pw2', 'ph1', 'pa1']) w.people.set(p, member());
  return w;
};
const set = (w: World, over: object) =>
  w.run((tx) =>
    updatePrefs(
      { orgId: ORG, pid: 'pw1', oa: false, units: {} },
      {
        push: true,
        email: true,
        quietHours: null,
        mutedKinds: [],
        digest: 'weekly',
        ...over,
      } as never,
      tx,
      w,
    ),
  );
const deps = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  directory: w.directory,
  log: (m: string, d: object) => void w.logs.push([m, d]),
});
const emit = (w: World, type: string, payload: unknown, id: string) =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });

it('[R-NOT-020] a personal notice reaches the phone and the subject line with no content, and a host notice names nobody', async () => {
  const w = worker();
  emit(w, 'attendance.noShow', { path: SLOT_PATH, personId: 'pw1' }, 'a');
  emit(w, 'slot.released', { path: SLOT_PATH, personId: 'pw1' }, 'b');
  await consumeDomainEvent(deps(w), ORG, 'a');
  await consumeDomainEvent(deps(w), ORG, 'b');
  await jobsOf(w).fanOut();
  await jobsOf(w).send();
  const own = w.pushes.filter((p) => p.title === PERSONAL_TITLE);
  expect(own.length).toBeGreaterThan(0);
  expect(own.every((p) => p.body === PERSONAL_BODY)).toBe(true);
  const hostMail = w.emails.find((e) => e.subject === '1 slot reopened');
  expect(hostMail?.text).not.toMatch(/pw1|worker|minutes/);
  expect(w.emails.find((e) => e.text.includes('No check-in recorded'))?.subject).toBe(
    PERSONAL_TITLE,
  );
});

it('[R-NOT-022] in the organization quiet hours a competitive alert holds the push for everyone, sends the email now, and releases at the window end', async () => {
  const w = worker();
  await set(w, { quietHours: null });
  const j = jobsOf(w);
  w.clock = Date.UTC(2027, 2, 8, 8, 30); // 00:30 Pacific, 58 hours before the start
  emitEvent(w, 'lk', 'event.locked', { path: EVENT_PATH });
  await j.consume('lk');
  await j.fanOut();
  await j.send();
  expect(w.emails.length).toBeGreaterThan(0);
  expect(w.pushes).toHaveLength(0);
  w.clock = Date.UTC(2027, 2, 8, 15, 5); // 07:05 Pacific
  await j.send();
  expect(w.pushes.length).toBeGreaterThan(0);
});

it('[R-NOT-023] a person who switched everything off still gets every required check-in and contest notice by email', async () => {
  const w = worker();
  await set(w, {
    push: false,
    email: false,
    digest: 'off',
    mutedKinds: ['slots_open', 'slot_claimed', 'weekly_summary'],
  });
  emit(w, 'attendance.checkedIn', { path: SLOT_PATH, personId: 'pw1', method: 'host' }, 'a');
  emit(w, 'attendance.noShow', { path: SLOT_PATH, personId: 'pw1' }, 'b');
  emit(w, 'contest.decided', { path: SLOT_PATH, personId: 'pw1' }, 'c');
  for (const id of ['a', 'b', 'c']) await consumeDomainEvent(deps(w), ORG, id);
  w.clock = START + 2 * HOUR;
  await jobsOf(w).send();
  expect(w.emails).toHaveLength(3);
  expect(w.emails.every((e) => e.to === 'worker.one@university.test')).toBe(true);
});

it('[R-NOT-023] a time or room change tells the hosts and the assigned workers only, required, with no name or hours in the preview, and re-offers each freed spot', async () => {
  const w = worker();
  w.workers = ['pw2', 'pw3'];
  w.people.set('pw3', member());
  const at = { path: SLOT_PATH, unitId: 'u1' };
  emit(w, 'event.changed', { path: EVENT_PATH }, 'a');
  emit(w, 'slot.moved', { ...at, personId: 'pw1' }, 'b');
  emit(w, 'slot.unassigned', { ...at, personId: 'pw2', reason: 'time_conflict' }, 'c');
  emit(w, 'slot.reopened', { ...at, path: `${EVENT_PATH}/slots/s2` }, 'd');
  for (const id of ['a', 'b', 'c', 'd']) await consumeDomainEvent(deps(w), ORG, id);
  const kinds = w.outbox().map((m) => `${m.kind}>${m.recipientId}`);
  expect(kinds).toEqual(
    expect.arrayContaining(['host_event_changed>ph1', 'shift_changed>pw1', 'shift_released>pw2']),
  );
  expect(kinds.filter((k) => k.startsWith('host_event_changed')).length).toBe(1);
  await jobsOf(w).fanOut();
  const reopened = w.outbox().filter((m) => m.kind === 'slot_reopened');
  // One alert per freed spot and eligible worker.
  expect(reopened.map((m) => m.recipientId).sort()).toEqual(['pw2', 'pw2', 'pw3', 'pw3']);
  expect(reopened.every((m) => m.channels.length === 2)).toBe(true);
  await jobsOf(w).send();
  const notices = w.pushes.filter(
    (p) => p.title === PERSONAL_TITLE || p.title === 'Your event changed',
  );
  expect(JSON.stringify(notices)).not.toMatch(/pw\d|minutes|hours/);
});
