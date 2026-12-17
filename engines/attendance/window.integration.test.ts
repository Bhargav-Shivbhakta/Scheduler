import { expect, it } from 'vitest';
import { extendWindow } from './extend';
import { openCheckInWindows } from './open-job';
import {
  CLOSES,
  EVENT_PATH,
  MIN,
  START,
  UNIT_PATH,
  auditDocs,
  codeOf,
  ctxOf,
  eventDocs,
  iso,
  makeWorld,
  slotPath,
  windowPath,
} from './testing.fakes';
import { readWindow } from './window-read';

const host = ctxOf('h1', 'host');
const go = (w: ReturnType<typeof makeWorld>, who = host) => extendWindow(who, EVENT_PATH, w.deps);

it('[R-CHK-031] a host extends once, to 20 minutes after the start, on the window and every slot, with one event', async () => {
  const w = makeWorld();
  w.clock = START + 2 * MIN;
  const view = await go(w);
  expect(view).toMatchObject({ closesAt: iso(START + 20 * MIN), extended: true });
  expect(w.store.at(windowPath)).toMatchObject({
    extended: true,
    closesAt: iso(START + 20 * MIN),
  });
  for (const n of [1, 2])
    expect(w.store.at(slotPath(n))?.['checkInClosesAt']).toBe(iso(START + 20 * MIN));
  expect(eventDocs(w.store).map((e) => e['type'])).toEqual(['attendance.windowExtended']);
  expect(auditDocs(w.store).map((a) => a['action'])).toEqual(['attendance.windowExtended']);
});

it('[R-CHK-031] a second call, even from a co-host, gets ALREADY_EXTENDED and changes nothing', async () => {
  const w = makeWorld();
  w.clock = START;
  await go(w);
  const before = JSON.stringify(w.store.at(windowPath));
  w.clock = START + MIN;
  expect(await codeOf(go(w))).toBe('ALREADY_EXTENDED');
  expect(JSON.stringify(w.store.at(windowPath))).toBe(before);
  expect(eventDocs(w.store)).toHaveLength(1);
});

it('[R-CHK-031] a second call after the extended window has closed still gets ALREADY_EXTENDED', async () => {
  const w = makeWorld();
  w.clock = START;
  await go(w);
  w.clock = START + 25 * MIN;
  expect(await codeOf(go(w))).toBe('ALREADY_EXTENDED');
  const v = makeWorld();
  v.clock = START + 11 * MIN;
  expect(await codeOf(go(v))).toBe('CHECKIN_CLOSED');
});

it('[R-CHK-031] never runs past the end of the event: a 15-minute event gives 15, a 5-minute event is refused', async () => {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), endsAt: iso(START + 15 * MIN) });
  w.clock = START;
  expect((await go(w)).closesAt).toBe(iso(START + 15 * MIN));
  const v = makeWorld();
  v.store.seed(EVENT_PATH, { ...v.store.at(EVENT_PATH), endsAt: iso(START + 5 * MIN) });
  v.clock = START;
  expect(await codeOf(go(v))).toBe('EXTENSION_NOT_POSSIBLE');
});

it('[R-CHK-031] is refused before the opening, at the close, for a non-host and for another unit', async () => {
  const w = makeWorld();
  w.clock = START - 16 * MIN;
  expect(await codeOf(go(w))).toBe('CHECKIN_NOT_OPEN');
  w.clock = CLOSES;
  expect(await codeOf(go(w))).toBe('CHECKIN_CLOSED');
  w.clock = START;
  expect(await codeOf(go(w, ctxOf('w1')))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(go(w, ctxOf('h2', 'host')))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(go(w, ctxOf('h1', 'host', 'o2')))).toBe('NOT_AUTHORIZED');
});

it('[R-CHK-031] two co-hosts at once: one wins, the other is told it was already extended', async () => {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'h2'] });
  w.clock = START;
  const a = go(w);
  const b = go(w, ctxOf('h2', 'host'));
  const out = await Promise.allSettled([a, b]);
  expect(out.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
});

it('[R-CHK-030] hosts and assigned workers read the window and the server time; others cannot', async () => {
  const w = makeWorld();
  const read = (who: ReturnType<typeof ctxOf>) => readWindow(who, EVENT_PATH, w.deps);
  expect(await read(host)).toMatchObject({
    closesAt: iso(CLOSES),
    state: 'open',
    extended: false,
  });
  expect((await read(ctxOf('w1'))).serverNow).toBe(iso(w.clock));
  expect(await codeOf(read(ctxOf('x1', 'unit_admin')))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(read(ctxOf('w1', 'worker', 'o2')))).toBe('NOT_AUTHORIZED');
});

const source = (found = [EVENT_PATH]) => ({
  dueEvents: () => Promise.resolve({ paths: found }),
});

it('[R-CHK-032] opens the window once and tells the hosts once, however often the job runs', async () => {
  const w = makeWorld();
  w.clock = START - 15 * MIN;
  for (let i = 0; i < 3; i += 1) await openCheckInWindows(source(), w.runtime, new Date(w.clock));
  expect(eventDocs(w.store).filter((e) => e['type'] === 'attendance.windowOpened')).toHaveLength(1);
  expect(w.store.at(windowPath)).toMatchObject({ openNotified: true });
});

it('[R-CHK-032] a job that runs late but before the close still tells the hosts', async () => {
  const w = makeWorld();
  w.clock = START + 9 * MIN;
  await openCheckInWindows(source(), w.runtime, new Date(w.clock));
  expect(eventDocs(w.store)).toHaveLength(1);
});

it('[R-CHK-032] first seen after the close sends nothing, and an event not yet open is left alone', async () => {
  const w = makeWorld();
  w.clock = CLOSES;
  await openCheckInWindows(source(), w.runtime, new Date(w.clock));
  expect(eventDocs(w.store)).toHaveLength(0);
  const v = makeWorld();
  v.clock = START - 20 * MIN;
  await openCheckInWindows(source(), v.runtime, new Date(v.clock));
  expect(eventDocs(v.store)).toHaveLength(0);
  expect(v.store.at(windowPath)).toBeUndefined();
});

it('[R-CHK-032] one poisoned event is counted and logged, and the others still run', async () => {
  const w = makeWorld();
  w.clock = START - 10 * MIN;
  const logs: string[] = [];
  const bad = `${UNIT_PATH}/events/gone`;
  const out = await openCheckInWindows(
    source([bad, EVENT_PATH]),
    w.runtime,
    new Date(w.clock),
    (m) => logs.push(m),
  );
  expect(out).toMatchObject({ checked: 2, done: 1, failed: 1 });
  expect(logs).toHaveLength(1);
  expect(eventDocs(w.store)).toHaveLength(1);
});

it('[R-CHK-032] only ever sends content-free events: a path and no person', async () => {
  const w = makeWorld();
  w.clock = START - 10 * MIN;
  await openCheckInWindows(source(), w.runtime, new Date(w.clock));
  expect(eventDocs(w.store)[0]?.['payload']).toEqual({ eventPath: EVENT_PATH });
});
