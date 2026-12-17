import { expect, it } from 'vitest';
import { adminCancelEvent, adminUpdateEvent, completeChange } from './admin';
import { addBusyBlock } from './busy';
import { createEvent } from './create';
import { lockDue } from './lock';
import { cancelEvent, updateEvent } from './update';
import {
  DAY,
  ORG,
  START,
  admin,
  codeOf,
  foreignHost,
  host,
  isoOf,
  makeWorld,
  post,
  run,
  worker,
  type World,
} from './testing.fakes';
import type { EventDoc } from './types';

const MIN = 60_000;
const trail = (w: World) => {
  const read = (dir: string, key: string) =>
    w.store
      .paths(`orgs/${ORG}/${dir}/`)
      .map((p) => w.store.at(p) as Record<string, unknown>)
      .sort((a, b) => String(a['at']).localeCompare(String(b['at'])))
      .map((d) => d[key]);
  return { actions: read('audit', 'action'), types: read('domainEvents', 'type') };
};

it('[R-EXM-001] [R-EXM-003] [R-EXM-004] [R-ACC-015] [R-EXM-016] [R-STF-013] [R-EXM-020] post, lock by job, admin change, complete, cancel', async () => {
  const w = makeWorld();
  const { path, event } = await run(w, () => createEvent(host, post(), w.deps));
  expect(event).toMatchObject({ status: 'scheduled', version: 1, requiredSlots: 2 });

  w.clock = START - 7 * DAY;
  await run(w, () => lockDue(path, w.deps));
  expect(w.slots.named('openSlots')).toHaveLength(1);
  expect(await codeOf(run(w, () => updateEvent(host, path, { kind: 'final' }, 2, w.deps)))).toBe(
    'EVENT_LOCKED',
  );

  const moved = { startsAt: isoOf(START + DAY), endsAt: isoOf(START + DAY + 120 * MIN) };
  const changed = await run(w, () => adminUpdateEvent(admin, path, moved, 2, w.deps));
  expect(changed.event).toMatchObject({ status: 'changing', version: 3, creditMinutes: 150 });
  expect(await codeOf(run(w, () => adminUpdateEvent(admin, path, moved, 3, w.deps)))).toBe(
    'EVENT_CHANGING',
  );

  const done = await run(w, () => completeChange(path, 3, w.deps));
  expect(done.event).toMatchObject({ status: 'locked', version: 4 });
  const gone = await run(w, () => adminCancelEvent(admin, path, 'schedule_change', 4, w.deps));
  expect(gone.event).toMatchObject({ status: 'changing', cancelling: true });
  await run(w, () => completeChange(path, 5, w.deps));
  expect(w.store.at<EventDoc>(path)).toMatchObject({ status: 'cancelled', version: 6 });

  const t = trail(w);
  expect(t.types.filter((x) => x !== 'event.updated' && x !== 'event.cancelled')).toEqual(
    expect.arrayContaining(['event.created', 'event.locked', 'event.changed', 'event.cancelling']),
  );
  expect(t.actions).toContain('event.created');
  // A change that frees or creates no slot emits no `slot.reopened` (P-44).
  expect(t.types).not.toContain('slot.reopened');
  expect(t.actions).toHaveLength(t.types.filter((x) => x !== 'slot.reopened').length);
});

it('[R-EXM-009] [R-EXM-012] [R-EXM-014] short notice: locked at posting, host corrects for 15 minutes, then EVENT_LOCKED', async () => {
  const w = makeWorld();
  w.clock = START - 2 * DAY;
  const { path, event } = await run(w, () => createEvent(host, post(), w.deps));
  expect(event).toMatchObject({ status: 'locked', shortNotice: true });
  expect(trail(w).types).toEqual(expect.arrayContaining(['event.created', 'event.locked']));

  w.clock += 5 * MIN;
  const shift = { startsAt: isoOf(START + DAY), endsAt: isoOf(START + DAY + 75 * MIN) };
  const fixed = await run(w, () => updateEvent(host, path, shift, 1, w.deps));
  expect(fixed.event.status).toBe('changing');
  await run(w, () => completeChange(path, 2, w.deps));

  w.clock += 20 * MIN;
  expect(await codeOf(run(w, () => updateEvent(host, path, shift, 3, w.deps)))).toBe(
    'EVENT_LOCKED',
  );
  expect(await codeOf(run(w, () => cancelEvent(host, path, 'other', 3, w.deps)))).toBe(
    'EVENT_LOCKED',
  );
});

it('[R-EXM-027] a host move into the lock window locks and opens slots in one transaction, short notice applied', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.clock = START - 8 * DAY;
  const soon = START - 2 * DAY;
  const patch = { startsAt: isoOf(soon), endsAt: isoOf(soon + 3_600_000) };
  const { event } = await run(w, () => updateEvent(host, path, patch, 1, w.deps));
  expect(event).toMatchObject({ status: 'locked', shortNotice: true, alertsSent: [] });
  expect(w.slots.named('openSlots')).toHaveLength(0);
  expect(w.store.at(`${path}/slots/s1`)).toMatchObject({ state: 'open' });
  expect(trail(w).types).toContain('event.locked');
});

it('[R-EXM-009] [R-EXM-003] a failed audit write rolls the whole short-notice post back', async () => {
  const w = makeWorld();
  w.clock = START - 2 * DAY;
  w.store.seed(`orgs/${ORG}/domainEvents/lk_id001`, { type: 'event.locked' });
  expect(await codeOf(run(w, () => createEvent(host, post(), w.deps)))).toBe('ALREADY_EXISTS');
  expect(w.store.paths(`orgs/${ORG}/units/u1/events/`)).toHaveLength(0);
  expect(w.store.paths(`orgs/${ORG}/audit/`)).toHaveLength(0);
});

it('[R-ACC-015] [R-EXM-014] other organizations and units never reach the event', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.clock = START - 7 * DAY;
  await run(w, () => lockDue(path, w.deps));
  const stranger = { ...admin, orgId: 'orgB' };
  expect(
    await codeOf(run(w, () => adminUpdateEvent(stranger, path, { kind: 'x' }, 2, w.deps))),
  ).toBe('NOT_AUTHORIZED');
  expect(
    await codeOf(run(w, () => updateEvent(foreignHost, path, { kind: 'final' }, 2, w.deps))),
  ).toBe('NOT_AUTHORIZED');
  expect(w.store.at<EventDoc>(path)?.version).toBe(2);
});

it('[R-CLM-023] a block over a held slot is saved with a warning, in one transaction with its audit entry', async () => {
  const w = makeWorld();
  w.bookings.held = [`orgs/${ORG}/units/u1/events/e1/slots/s1`];
  const block = { kind: 'once', startsAt: START, endsAt: START + 3_600_000 };
  const personPath = `orgs/${ORG}/people/pw1`;
  const out = await run(w, () => addBusyBlock(worker, { personPath, pattern: block }, w.deps));
  expect(out.warning?.slotPaths).toHaveLength(1);
  expect(w.store.paths(`${personPath}/busyBlocks/`)).toHaveLength(1);
  expect(trail(w).actions).toEqual(['busy.added']);
  expect(w.bookings.replaced).toHaveLength(1);
});

it('[R-PRV-029] a worker adds a block over a held slot; the trail shows source and kind only', async () => {
  const w = makeWorld();
  w.bookings.held = [`orgs/${ORG}/units/u1/events/e1/slots/s1`];
  const personPath = `orgs/${ORG}/people/pw1`;
  const block = { kind: 'once', startsAt: START, endsAt: START + 3_600_000 };
  await run(w, () => addBusyBlock(worker, { personPath, pattern: block }, w.deps));
  const docs = [
    ...w.store.paths(`orgs/${ORG}/audit/`),
    ...w.store.paths(`orgs/${ORG}/domainEvents/`),
  ];
  expect(docs).toHaveLength(2);
  const text = docs.map((p) => JSON.stringify(w.store.at(p))).join('');
  expect(text).toContain('"kind":"once"');
  expect(text).not.toMatch(/startsAt|endsAt|pattern/);
});

it('[R-EXM-034] short-notice slots are created open in the posting transaction, never opened after', async () => {
  const w = makeWorld();
  w.clock = START - 7 * DAY;
  const { path, event } = await run(w, () => createEvent(host, post(), w.deps));
  expect(event.shortNotice).toBe(true);
  expect(w.slots.named('createSlots')).toHaveLength(1);
  expect(w.slots.named('createSlots')[0]?.args[3]).toBe('open');
  expect(w.slots.named('openSlots')).toHaveLength(0);
  const states = [1, 2].map((i) => w.store.at(`${path}/slots/s${i}`)?.['state']);
  expect(states).toEqual(['open', 'open']);
  w.slots.failOn = 'createSlots';
  await expect(run(w, () => createEvent(host, post(), w.deps))).rejects.toThrow('slot port failed');
});

it('[R-EXM-032] no change or cancel reaches an event that has started, at any role', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.clock = START - 7 * DAY;
  await run(w, () => lockDue(path, w.deps));
  w.clock = START + 3 * 3_600_000;
  const shift = { startsAt: isoOf(START + DAY), endsAt: isoOf(START + DAY + 3_600_000) };
  const codes = [
    await codeOf(run(w, () => updateEvent(host, path, shift, 2, w.deps))),
    await codeOf(run(w, () => cancelEvent(host, path, 'other', 2, w.deps))),
    await codeOf(run(w, () => adminUpdateEvent(admin, path, shift, 2, w.deps))),
    await codeOf(run(w, () => adminCancelEvent(admin, path, 'other', 2, w.deps))),
  ];
  expect(codes).toEqual(Array(4).fill('EVENT_STARTED'));
  expect(w.store.at<EventDoc>(path)).toMatchObject({ status: 'locked', version: 2 });
});
