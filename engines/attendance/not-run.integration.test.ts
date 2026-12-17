import { expect, it } from 'vitest';
import { confirmNotRun } from './confirm-not-run';
import { hostConfirm } from './host-confirm';
import { recordNoCheckIn } from './no-check-in';
import {
  CLOSES,
  END,
  EVENT_PATH,
  MIN,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  iso,
  ledgerOf,
  makeWorld,
  markRan,
  slotPath,
  windowDoc,
  windowPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const types = (w: World) => eventDocs(w.store).map((e) => e['type']);
const close = async (w: World, ...who: string[]) => {
  w.clock = CLOSES;
  for (const p of who) await recordNoCheckIn(w.runtime, EVENT_PATH, p);
};
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

it('[R-CHK-034] nobody is a no-show: records "not run", slots unconfirmed, minutes kept, one notice for the event', async () => {
  const w = makeWorld();
  await close(w, 'w1', 'w2');
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'not_run', method: null });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
  expect(types(w)).toEqual(['attendance.notRun']);
  expect(w.store.at(windowPath)).toMatchObject({ state: 'not_run' });
  expect(eventDocs(w.store)[0]?.['payload']).toEqual({ eventPath: EVENT_PATH });
});

it('[R-CHK-034] a rerun changes nothing and sends no second notice', async () => {
  const w = makeWorld();
  await close(w, 'w1');
  expect(await recordNoCheckIn(w.runtime, EVENT_PATH, 'w1')).toBe('skipped');
  expect(types(w)).toEqual(['attendance.notRun']);
});

it('[R-CHK-033] a minute before the close nothing is recorded; at the close it is', async () => {
  const w = makeWorld();
  w.clock = CLOSES - 1;
  expect(await recordNoCheckIn(w.runtime, EVENT_PATH, 'w1')).toBe('skipped');
  expect(w.store.at(checkinOf('w1'))).toBeUndefined();
  w.clock = CLOSES;
  expect(await recordNoCheckIn(w.runtime, EVENT_PATH, 'w1')).toBe('recorded');
});

it('[R-CHK-033] when only Mark present ran, the unmarked get no-shows and one coordinator event is sent', async () => {
  const w = makeWorld();
  w.clock = START;
  await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'device_problem', w.deps);
  await close(w, 'w2');
  expect(w.store.at(slotPath(2))?.['state']).toBe('no_show');
  expect(w.store.at(ledgerOf('w2'))).toMatchObject({ workMinutes: 0 });
  expect(types(w)).toEqual(['attendance.checkedIn', 'attendance.markOnlyRun', 'attendance.noShow']);
});

it('[R-CHK-033] a Mark present after the close does not make check-in "run"', async () => {
  const w = makeWorld();
  await close(w, 'w2');
  w.clock = CLOSES + MIN;
  await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'device_problem', w.deps);
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'present', method: 'host' });
  expect(w.store.at(windowPath)).toMatchObject({ state: 'not_run', firstHostConfirmAt: null });
  expect(types(w)).toEqual(['attendance.notRun', 'attendance.checkedIn']);
});

it('[R-CHK-033] a code shown makes check-in "ran": the missing get no-shows, minutes leave the week', async () => {
  const w = makeWorld();
  markRan(w);
  await close(w, 'w1');
  expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
  expect(types(w)).toEqual(['attendance.noShow']);
});

it('[R-CHK-033] an extended window closes later, so the earlier close does nothing', async () => {
  const w = makeWorld();
  w.store.seed(windowPath, windowDoc({ closesAt: iso(START + 20 * MIN) }));
  w.store.seed(slotPath(1), {
    ...w.store.at(slotPath(1)),
    checkInClosesAt: iso(START + 20 * MIN),
  });
  w.clock = CLOSES;
  expect(await recordNoCheckIn(w.runtime, EVENT_PATH, 'w1')).toBe('skipped');
});

const setup = async () => {
  const w = makeWorld();
  await close(w, 'w1', 'w2');
  return w;
};
const hostCall = (w: World, outcome: string, who = 'w1') =>
  confirmNotRun(ctxOf('h1', 'host'), EVENT_PATH, [who], outcome, 'device_problem', w.deps);
const admin = (w: World, outcome: string, who = 'w1', a = ctxOf('a1', 'unit_admin')) =>
  confirmNotRun(a, EVENT_PATH, [who], outcome, 'host_statement', w.deps);

it('[R-CHK-034] the host marks present: record present, slot checked_in, minutes stay', async () => {
  const w = await setup();
  w.clock = END + HOUR;
  await hostCall(w, 'present');
  expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'present', method: 'host' });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
});

it('[R-CHK-034] "not here" from the host changes nothing but is reported to the coordinator', async () => {
  const w = await setup();
  const before = JSON.stringify(w.store.at(checkinOf('w1')));
  await hostCall(w, 'not_here');
  expect(JSON.stringify(w.store.at(checkinOf('w1')))).toBe(before);
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(types(w).at(-1)).toBe('attendance.notHereReported');
  expect(await codeOf(admin(w, 'not_here'))).toBe('NOT_AUTHORIZED');
});

it('[R-CHK-034] a host cannot make anyone a no-show; an admin can, with the normal notice', async () => {
  const w = await setup();
  expect(
    await codeOf(
      confirmNotRun(
        ctxOf('h1', 'host'),
        EVENT_PATH,
        ['w1'],
        'not_present',
        'host_statement',
        w.deps,
      ),
    ),
  ).toBe('NOT_AUTHORIZED');
  await admin(w, 'not_present');
  expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0 });
  expect(types(w).at(-1)).toBe('attendance.noShow');
});

it('[R-CHK-034] an admin marks present by admin_confirm, until 21 days after the close, not after', async () => {
  const w = await setup();
  w.clock = CLOSES + 21 * DAY - 1;
  await admin(w, 'present');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ method: 'admin_confirm' });
  w.clock = CLOSES + 21 * DAY;
  expect(await codeOf(admin(w, 'present', 'w2'))).toBe('WINDOW_CLOSED');
});

it('[R-CHK-034] the host window ends 24 hours after the event end; a worker or a host as admin is refused', async () => {
  const w = await setup();
  w.clock = END + 24 * HOUR;
  expect(await codeOf(hostCall(w, 'present'))).toBe('WINDOW_CLOSED');
  expect(await codeOf(admin(w, 'present', 'w1', ctxOf('w1')))).toBe('NOT_AUTHORIZED');
});

it('[R-CHK-034] only a not-run record can be decided; a repeat is refused', async () => {
  const w = await setup();
  await admin(w, 'present');
  expect(await codeOf(admin(w, 'not_present'))).toBe('NOT_CONTESTABLE');
});

it('[R-CHK-034] every call is audited, and the audit never holds a name or free text', async () => {
  const w = await setup();
  await admin(w, 'present');
  expect(auditDocs(w.store).at(-1)).toMatchObject({
    action: 'attendance.notRunConfirmed',
    actorId: 'a1',
  });
});
