import { expect, it } from 'vitest';
import { confirmNotRun } from './confirm-not-run';
import { hostConfirm } from './host-confirm';
import { recordNoCheckIn } from './no-check-in';
import {
  CLOSES,
  EVENT_PATH,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  ledgerOf,
  makeWorld,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';
import { unconfirm } from './undo';

const host = ctxOf('h1', 'host');
const mark = (w: World) => hostConfirm(host, EVENT_PATH, ['w1'], 'device_problem', w.deps);
const undo = (w: World, who = host) => unconfirm(who, checkinOf('w1'), w.deps);

it('[R-CHK-036] at 11.999 seconds the host undoes it: slot and record go back, audited', async () => {
  const w = makeWorld();
  w.clock = START;
  await mark(w);
  w.clock += 11_999;
  expect(await undo(w)).toMatchObject({ undone: true });
  expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
  expect(w.store.at(checkinOf('w1'))).toBeUndefined();
  expect(auditDocs(w.store).at(-1)).toMatchObject({
    action: 'attendance.confirmUndone',
    actorId: 'h1',
  });
  expect(eventDocs(w.store).at(-1)).toMatchObject({ type: 'attendance.confirmUndone' });
});

it('[R-CHK-036] at 12 seconds it is too late, and nothing changes', async () => {
  const w = makeWorld();
  w.clock = START;
  await mark(w);
  w.clock += 12_000;
  expect(await codeOf(undo(w))).toBe('UNDO_EXPIRED');
  expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
});

it('[R-CHK-036] only the host who marked it may undo; a worker and another host cannot', async () => {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'h2'] });
  w.clock = START;
  await mark(w);
  expect(await codeOf(undo(w, ctxOf('h2', 'host')))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(undo(w, ctxOf('w1')))).toBe('NOT_AUTHORIZED');
  expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
});

it('[R-CHK-036] a second undo changes nothing', async () => {
  const w = makeWorld();
  w.clock = START;
  await mark(w);
  await undo(w);
  const events = eventDocs(w.store).length;
  expect(await undo(w)).toMatchObject({ undone: false });
  expect(eventDocs(w.store)).toHaveLength(events);
});

it('[R-CHK-036] after the close it follows the close-out: a no-show whose minutes leave the week again', async () => {
  const w = makeWorld();
  w.clock = CLOSES - 5_000;
  await mark(w);
  w.clock = CLOSES + 2_000;
  await undo(w);
  expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0 });
  expect(eventDocs(w.store).map((e) => e['type'])).toContain('attendance.noShow');
});

it('[R-CHK-036] undoing a confirmation of a not-run event goes back to "unconfirmed"', async () => {
  const w = makeWorld();
  w.clock = CLOSES;
  await recordNoCheckIn(w.runtime, EVENT_PATH, 'w1');
  await confirmNotRun(host, EVENT_PATH, ['w1'], 'present', 'device_problem', w.deps);
  await undo(w);
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'not_run' });
});

it('[R-CHK-036] the audit and the event name no worker text and no code', async () => {
  const w = makeWorld();
  w.clock = START;
  await mark(w);
  await undo(w);
  expect(JSON.stringify(eventDocs(w.store).at(-1))).not.toMatch(/code|name/i);
});
