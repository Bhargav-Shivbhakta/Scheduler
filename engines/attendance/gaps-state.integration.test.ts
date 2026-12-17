import { expect, it, vi } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import { readEventCheckins } from './admin-reads';
import { hostConfirm } from './host-confirm';
import { defaultJobLog, eachPath } from './jobs-common';
import {
  CLOSES,
  EVENT_PATH,
  KEY_A,
  MIN,
  START,
  UNIT_PATH,
  checkinOf,
  codeOf,
  ctxOf,
  iso,
  makeWorld,
  slotPath,
  windowDoc,
  windowPath,
} from './testing.fakes';
import type { World } from './testing.fakes';
import { unconfirm } from './undo';
import { readWindow } from './window-read';

const host = ctxOf('h1', 'host');
const mark = (w: World) => hostConfirm(host, EVENT_PATH, ['w1'], 'device_problem', w.deps);
const undo = (w: World, who = host) => unconfirm(who, checkinOf('w1'), w.deps);

it('[R-CHK-036] a host of another organization, and a record that was not a Mark present, change nothing', async () => {
  const w = makeWorld();
  w.clock = START;
  expect(await codeOf(undo(w, ctxOf('h1', 'host', 'o2')))).toBe('NOT_AUTHORIZED');
  expect(await undo(w)).toMatchObject({ undone: false });
  await checkIn(ctxOf('w1'), EVENT_PATH, codeFor(KEY_A, 'e1', 'w1', windowOf(w.clock)), w.deps);
  expect(await undo(w)).toMatchObject({ undone: false });
  expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
});

it('[R-CHK-036] a record that does not match its path, or a slot that moved on, is a bad record', async () => {
  const w = makeWorld();
  w.clock = START;
  await mark(w);
  const doc = w.store.at(checkinOf('w1')) as Record<string, unknown>;
  w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'assigned' });
  expect(await codeOf(undo(w))).toBe('RECORD_INVALID');
  w.store.seed(checkinOf('w1'), { ...doc, personId: 'w2' });
  expect(await codeOf(undo(w))).toBe('RECORD_INVALID');
});

it('[R-CHK-036] after a close that found the event "not run", an undone confirmation goes to "unconfirmed"', async () => {
  const w = makeWorld();
  w.clock = CLOSES - 5_000;
  await mark(w);
  w.store.seed(windowPath, { ...w.store.at(windowPath), state: 'not_run' });
  w.clock = CLOSES + 2_000;
  await undo(w);
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'not_run' });
});

it('[R-CHK-030] the window read refuses a worker with no slot or a broken booking record, and a bad window record', async () => {
  const w = makeWorld();
  const read = (who = ctxOf('w9')) => readWindow(who, EVENT_PATH, w.deps);
  expect(await codeOf(read())).toBe('NOT_AUTHORIZED');
  w.store.seed('orgs/o1/people/w9/booking/t1', { broken: true });
  expect(await codeOf(read())).toBe('NOT_AUTHORIZED');
  w.store.seed(windowPath, windowDoc({ closesAt: 'soon' }));
  expect(await codeOf(read(ctxOf('w1')))).toBe('RECORD_INVALID');
});

it('[R-CHK-035] the plain admin read never shows lateness; the summary read shows it for a late record only', async () => {
  const w = makeWorld();
  w.store.seed(windowPath, windowDoc({ firstCodeShownAt: iso(START - 5 * MIN) }));
  w.clock = START + 2 * MIN;
  const code = codeFor(KEY_A, 'e1', 'w1', windowOf(w.clock));
  await checkIn(ctxOf('w1'), EVENT_PATH, code, w.deps);
  const admin = ctxOf('a1', 'unit_admin');
  const read = (afterStart: boolean) =>
    w.runtime.transact((s) => readEventCheckins(admin, EVENT_PATH, s, { afterStart }));
  const plain = await read(false);
  const summary = await read(true);
  expect(JSON.stringify(plain)).not.toMatch(/afterStartAt|late/);
  expect(summary).toMatchObject({ ok: true, value: [{ afterStartAt: iso(w.clock) }] });
  await hostConfirm(host, EVENT_PATH, ['w2'], 'device_problem', w.deps);
  const rows = (await read(true)) as unknown as { value: Record<string, unknown>[] };
  expect(rows.value.filter((r) => 'afterStartAt' in r)).toHaveLength(1);
});

it('[R-CHK-030] check-in for an event that is not locked is refused like a wrong code', async () => {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), status: 'cancelled' });
  const code = codeFor(KEY_A, 'e1', 'w1', windowOf(w.clock));
  expect(await codeOf(checkIn(ctxOf('w1'), EVENT_PATH, code, w.deps))).toBe('CODE_INVALID');
});

it('[R-CHK-032] a job logs a failing path by its error code, name or a fixed word, and never stops', async () => {
  const logs: Record<string, string>[] = [];
  const failures = [{ code: 'BUSY' }, new TypeError('x'), null];
  const page = () => Promise.resolve({ paths: ['a', 'b', 'c'] });
  let n = 0;
  const one = () => {
    const e = failures[n++];
    return e === undefined ? Promise.resolve(true) : Promise.reject(e);
  };
  const out = await eachPath(page, one, (_m, d) => logs.push(d));
  expect(out).toMatchObject({ checked: 3, failed: 3 });
  expect(logs.map((l) => Object.values(l).join())).toEqual(
    expect.arrayContaining([
      expect.stringContaining('BUSY'),
      expect.stringContaining('TypeError'),
      expect.stringContaining('Error'),
    ]),
  );
});

it('[R-CHK-032] with no log given a failing path is written to the error output, path only', async () => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await eachPath(
    () => Promise.resolve({ paths: [`${UNIT_PATH}/events/e1`] }),
    () => Promise.reject(new Error('boom')),
    defaultJobLog,
  );
  expect(spy).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(spy.mock.calls)).not.toMatch(/boom/);
  spy.mockRestore();
});
