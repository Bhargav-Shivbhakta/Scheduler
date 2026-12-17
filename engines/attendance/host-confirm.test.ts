import { describe, expect, it } from 'vitest';
import { checkIn } from './check-in';
import { codeFor, windowOf } from './code';
import { hostConfirm } from './host-confirm';
import {
  EVENT_PATH,
  END,
  KEY_A,
  MIN,
  START,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  iso,
  makeWorld,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const confirm = (
  w: World,
  people: unknown = ['w1'],
  reason: unknown = 'device_problem',
  who = ctxOf('h1', 'host'),
) => hostConfirm(who, EVENT_PATH, people, reason, w.deps);
const HOUR = 60 * MIN;

describe('hostConfirm', () => {
  it('[R-CHK-014] marks a worker present with method host and a host timestamp, audits and emits', async () => {
    const w = makeWorld();
    const out = await confirm(w, ['w1', 'w2'], 'no_device');
    expect(out.map((o) => [o.status, o.method, o.existing])).toEqual([
      ['present', 'host', false],
      ['present', 'host', false],
    ]);
    expect(w.store.at(checkinOf('w1'))).toMatchObject({
      status: 'present',
      method: 'host',
      at: iso(w.clock),
      hostConfirmedAt: iso(w.clock),
      confirmedBy: 'h1',
      reasonCode: 'no_device',
    });
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(w.store.at(slotPath(2))?.['state']).toBe('checked_in');
    expect(auditDocs(w.store).map((a) => [a['action'], a['actorId'], a['reason']])).toEqual([
      ['attendance.hostConfirmed', 'h1', 'no_device'],
      ['attendance.hostConfirmed', 'h1', 'no_device'],
    ]);
    expect(eventDocs(w.store)).toMatchObject([
      { type: 'attendance.checkedIn', payload: { method: 'host', personId: 'w1' } },
      { type: 'attendance.checkedIn', payload: { method: 'host', personId: 'w2' } },
    ]);
  });
});

describe('hostConfirm (2)', () => {
  it('requires a fixed reason code: free text and codes about accommodation or health are refused', async () => {
    const w = makeWorld();
    for (const bad of [null, '', 'accommodation', 'medical', 'phone died, doctor said', 7, 'OTHER'])
      expect(await codeOf(confirm(w, ['w1'], bad))).toBe('INVALID_INPUT');
    expect(w.store.at(checkinOf('w1'))).toBeUndefined();
    for (const ok of ['device_problem', 'code_not_working', 'no_device', 'other']) {
      const fresh = makeWorld();
      expect(await codeOf(confirm(fresh, ['w1'], ok))).toBe('OK');
    }
  });

  it("only the event's own host may confirm; workers, admins and other hosts get NOT_AUTHORIZED", async () => {
    const w = makeWorld();
    for (const who of [
      ctxOf('h2', 'host'),
      ctxOf('w1', 'worker'),
      ctxOf('a1', 'unit_admin'),
      ctxOf('h1', 'host', 'o2'),
    ])
      expect(await codeOf(confirm(w, ['w1'], 'other', who))).toBe('NOT_AUTHORIZED');
    expect(w.store.paths('orgs/o1/audit/')).toEqual([]);
  });

  it('is open from 30 minutes before the start until 24 hours after the end, and closed outside', async () => {
    const w = makeWorld();
    w.clock = START - 30 * MIN - 1;
    expect(await codeOf(confirm(w))).toBe('WINDOW_CLOSED');
    w.clock = END + 24 * HOUR;
    expect(await codeOf(confirm(w))).toBe('WINDOW_CLOSED');
    w.clock = END + 24 * HOUR - 1;
    expect(await codeOf(confirm(w))).toBe('OK');
    const early = makeWorld();
    early.clock = START - 30 * MIN;
    expect(await codeOf(confirm(early))).toBe('OK');
  });
});

describe('hostConfirm (3)', () => {
  it('puts right a recorded missing check-in during the 24 hours: the slot returns to checked_in', async () => {
    const w = makeWorld();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'no_show' });
    w.store.seed(checkinOf('w1'), {
      eventId: 'e1',
      personId: 'w1',
      unitId: 'u1',
      hostIds: ['h1'],
      status: 'no_check_in',
      method: null,
      at: iso(END + 15 * MIN),
      hostConfirmedAt: null,
      confirmedBy: null,
      reasonCode: null,
      firstCodeShownAt: iso(START),
      contest: null,
      correction: null,
      updatedAt: iso(END + 15 * MIN),
      updatedBy: 'system',
    });
    w.clock = END + 3 * HOUR;
    await confirm(w, ['w1'], 'device_problem');
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(w.store.at(checkinOf('w1'))).toMatchObject({
      status: 'present',
      method: 'host',
      firstCodeShownAt: iso(START),
    });
  });
});

describe('hostConfirm (4)', () => {
  it('leaves a worker who is already present as they were (the first timestamp stays)', async () => {
    const w = makeWorld();
    w.clock = START;
    await checkIn(ctxOf('w1'), EVENT_PATH, codeFor(KEY_A, 'e1', 'w1', windowOf(w.clock)), w.deps);
    const first = w.store.at(checkinOf('w1'));
    w.clock += 5 * MIN;
    const out = await confirm(w, ['w1', 'w2']);
    expect(out.map((o) => o.existing)).toEqual([true, false]);
    expect(w.store.at(checkinOf('w1'))).toEqual(first);
    expect(
      auditDocs(w.store).filter((a) => a['action'] === 'attendance.hostConfirmed'),
    ).toHaveLength(1);
  });

  it('a person with no slot fails the whole call and nothing is written', async () => {
    const w = makeWorld();
    expect(await codeOf(confirm(w, ['w1', 'w9']))).toBe('NOT_ASSIGNED');
    expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
    expect(w.store.paths('orgs/o1/units/u1/checkins/')).toEqual([]);
  });

  it('bounds and cleans the list: 1 to 40 valid, distinct IDs', async () => {
    const w = makeWorld();
    for (const bad of [
      [],
      'w1',
      null,
      ['w1', '../x'],
      [7],
      Array.from({ length: 41 }, (_, i) => `p${i}`),
    ])
      expect(await codeOf(confirm(w, bad))).toBe('INVALID_INPUT');
    const out = await confirm(w, ['w1', 'w1']);
    expect(out).toHaveLength(1);
  });
});

describe('hostConfirm (5)', () => {
  it('refuses an event that has been cancelled (its slots are cancelled) with SLOT_STATE', async () => {
    const w = makeWorld();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'cancelled' });
    expect(await codeOf(confirm(w))).toBe('SLOT_STATE');
  });
});
