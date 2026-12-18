import { describe, expect, it } from 'vitest';
import { matchesCatalog } from '../audit';
import type { CatalogEventType } from '../audit';
import { checkIn, closeOutAttendance, contest, correct, currentCode, hostConfirm } from './index';
import {
  ledgerOf,
  EVENT_PATH,
  MIN,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  makeWorld,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const HOST = ctxOf('h1', 'host');
const show = (w: World, pid: string) => currentCode(HOST, EVENT_PATH, pid, w.deps);
const enter = (w: World, pid: string, code: string) =>
  checkIn(ctxOf(pid), EVENT_PATH, code, w.deps);
/** The real event's payload must carry exactly the fields the shared catalog lists (T-51). */
const inCatalog = (w: World, type: CatalogEventType) =>
  eventDocs(w.store)
    .filter((e) => e['type'] === type)
    .every((e) => matchesCatalog(type, e['payload'])) &&
  eventDocs(w.store).some((e) => e['type'] === type);
const everything = (w: World) => JSON.stringify([...w.store.docs.entries()]);

describe('check-in flow (integration)', () => {
  it('[R-CHK-004, R-CHK-009, R-CHK-010, R-CHK-011] the host shows the worker the code, the worker enters it, and the code is stored nowhere', async () => {
    const w = makeWorld();
    const view = await show(w, 'w1');
    expect(view.code).toMatch(/^\d{6}$/);
    const out = await enter(w, 'w1', view.code);
    expect(out).toMatchObject({ status: 'present', method: 'code', existing: false });
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(everything(w)).not.toContain(view.code);
    expect(await codeOf(currentCode(ctxOf('w1'), EVENT_PATH, 'w1', w.deps))).toBe('NOT_AUTHORIZED');
  });

  it('[R-CHK-005, R-CHK-007] the code changes each minute; the last one still works for 10 seconds', async () => {
    const w = makeWorld();
    w.clock = Math.floor(START / 60_000) * 60_000 - 10 * MIN;
    const first = await show(w, 'w1');
    w.clock += 60_000;
    const second = await show(w, 'w1');
    expect(second.code).not.toBe(first.code);
    w.clock += 10_000;
    expect(await codeOf(enter(w, 'w1', first.code))).toBe('CODE_INVALID');
    w.clock -= 1;
    expect(await codeOf(enter(w, 'w1', first.code))).toBe('OK');
  });

  it("[R-CHK-006, R-CHK-017] an absent worker cannot check in with another worker's code or a guess", async () => {
    const w = makeWorld();
    const present = await show(w, 'w1');
    expect(await codeOf(enter(w, 'w2', present.code))).toBe('CODE_INVALID');
    expect(await codeOf(enter(w, 'w2', '000000'))).toBe('CODE_INVALID');
    expect(await codeOf(enter(w, 'w9', present.code))).toBe('NOT_ASSIGNED');
    expect(w.store.at(slotPath(2))?.['state']).toBe('assigned');
    expect(w.store.at(checkinOf('w2'))).toBeUndefined();
  });
});

describe('check-in flow (integration) (2)', () => {
  it('[R-CHK-030] no code is shown before the window opens or after it closes, and a code from inside the window is refused outside it', async () => {
    const w = makeWorld();
    const view = await show(w, 'w1');
    w.clock = START + 10 * MIN;
    expect(await codeOf(show(w, 'w1'))).toBe('CHECKIN_CLOSED');
    expect(await codeOf(enter(w, 'w1', view.code))).toBe('CHECKIN_CLOSED');
    w.clock = START - 16 * MIN;
    expect(await codeOf(show(w, 'w1'))).toBe('CHECKIN_NOT_OPEN');
  });

  it('[R-CHK-003] only a host of this event can ask for a code', async () => {
    const w = makeWorld();
    for (const who of [ctxOf('h2', 'host'), ctxOf('w2'), ctxOf('a1', 'unit_admin')])
      expect(await codeOf(currentCode(who, EVENT_PATH, 'w1', w.deps))).toBe('NOT_AUTHORIZED');
    expect(auditDocs(w.store)).toEqual([]);
  });
});

describe('check-in flow (integration, 2)', () => {
  it('[R-CHK-008] a sixth attempt in a minute is refused, even with the right code', async () => {
    const w = makeWorld();
    const view = await show(w, 'w1');
    for (let i = 0; i < 5; i += 1)
      expect(await codeOf(enter(w, 'w1', '000000'))).toBe('CODE_INVALID');
    expect(await codeOf(enter(w, 'w1', view.code))).toBe('RATE_LIMITED');
    expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
  });

  it('[R-CHK-012, R-CHK-013] only the assigned worker checks in, and a second check-in keeps the first time', async () => {
    const w = makeWorld();
    const view = await show(w, 'w1');
    const first = await enter(w, 'w1', view.code);
    w.clock += MIN;
    const again = await enter(w, 'w1', view.code);
    expect(again).toMatchObject({ existing: true, at: first.at });
    expect(eventDocs(w.store).filter((e) => e['type'] === 'attendance.checkedIn')).toHaveLength(1);
  });

  it('[R-CHK-014] when a phone fails, the host marks the worker present with their own timestamp', async () => {
    const w = makeWorld();
    await hostConfirm(HOST, EVENT_PATH, ['w2'], 'device_problem', w.deps);
    expect(inCatalog(w, 'attendance.checkedIn')).toBe(true);
    expect(w.store.at(checkinOf('w2'))).toMatchObject({ status: 'present', method: 'host' });
    expect(w.store.at(checkinOf('w2'))?.['hostConfirmedAt']).toBe(new Date(w.clock).toISOString());
    expect(w.store.at(slotPath(2))?.['state']).toBe('checked_in');
  });
});

describe('check-in flow (integration, 2) (2)', () => {
  it('[R-CHK-033] after check-in closes, a worker with no check-in becomes no_show once (minutes out of the week), and the present are untouched', async () => {
    const w = makeWorld();
    await enter(w, 'w1', (await show(w, 'w1')).code);
    w.clock = START + 10 * MIN;
    const source = {
      dueWorkers: () =>
        Promise.resolve({
          rows: [
            { eventPath: EVENT_PATH, personId: 'w1', slotPath: slotPath(1) },
            { eventPath: EVENT_PATH, personId: 'w2', slotPath: slotPath(2) },
          ],
        }),
      blockedCount: () => Promise.resolve(0),
    };
    const run = () => closeOutAttendance(source, w.runtime, new Date(w.clock));
    expect(await run()).toMatchObject({ recorded: 1, failed: 0 });
    expect(await run()).toMatchObject({ recorded: 0, failed: 0 });
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(w.store.at(slotPath(2))?.['state']).toBe('no_show');
    expect(w.store.at(ledgerOf('w2'))).toMatchObject({ workMinutes: 0 });
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
    expect(eventDocs(w.store).filter((e) => e['type'] === 'attendance.noShow')).toHaveLength(1);
    expect(inCatalog(w, 'attendance.noShow')).toBe(true);
  });
});

describe('correction flow (integration)', () => {
  it('[R-CHK-021] a recorded missing check-in is contested by the worker and corrected by an admin, and Hours hears of it by event', async () => {
    const w = makeWorld();
    await show(w, 'w2');
    w.clock = START + 10 * MIN;
    const source = {
      dueWorkers: () =>
        Promise.resolve({
          rows: [{ eventPath: EVENT_PATH, personId: 'w1', slotPath: slotPath(1) }],
        }),
      blockedCount: () => Promise.resolve(0),
    };
    await closeOutAttendance(source, w.runtime, new Date(w.clock));
    w.clock += 24 * 60 * MIN;
    await contest(ctxOf('w1'), checkinOf('w1'), 'was_present', w.deps);
    await correct(ctxOf('a1', 'unit_admin'), checkinOf('w1'), 'present', 'record_error', w.deps);
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
    expect(eventDocs(w.store).map((e) => e['type'])).toContain('attendance.corrected');
    for (const type of ['attendance.contested', 'attendance.corrected'] as const)
      expect(inCatalog(w, type), type).toBe(true);
  });
});
