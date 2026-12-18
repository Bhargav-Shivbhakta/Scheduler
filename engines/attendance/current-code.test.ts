import { describe, expect, it } from 'vitest';
import { codeFor, qrPayloadOf, windowOf } from './code';
import { currentCode } from './current-code';
import {
  EVENT_PATH,
  KEY_A,
  MIN,
  START,
  END,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  emptyBooking,
  eventDocs,
  iso,
  makeWorld,
  slotPath,
} from './testing.fakes';

const view = (w: ReturnType<typeof makeWorld>, who = ctxOf('h1', 'host'), pid = 'w1') =>
  currentCode(who, EVENT_PATH, pid, w.deps);

describe('currentCode', () => {
  it('[R-CHK-004] shows the worker 6 digits and a QR payload from the HMAC of the current window', async () => {
    const w = makeWorld();
    const out = await view(w);
    const window = windowOf(w.clock);
    expect(out.code).toBe(codeFor(KEY_A, 'e1', 'w1', window));
    expect(out.qr).toBe(qrPayloadOf('e1', out.code));
    expect(out.qr).not.toContain('w1');
    expect(out.validUntil).toBe(iso((window + 1) * 60_000));
  });

  it('[R-CHK-003] only a host of this event may ask; another host, a worker and an admin get NOT_AUTHORIZED', async () => {
    const w = makeWorld();
    expect(await codeOf(view(w, ctxOf('h2', 'host')))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(view(w, ctxOf('w1', 'worker')))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(view(w, ctxOf('a1', 'unit_admin')))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(view(w, ctxOf('h1', 'host', 'o2')))).toBe('NOT_AUTHORIZED');
    expect(w.store.paths('orgs/o1/audit/')).toEqual([]);
  });

  it('[R-CHK-010] a worker cannot ask for their own code, even with the host role elsewhere', async () => {
    const w = makeWorld();
    expect(await codeOf(view(w, ctxOf('w1', 'worker'), 'w1'))).toBe('NOT_AUTHORIZED');
  });

  it('[R-CHK-030] shows no code before check-in opens (15 minutes before the start) or once it closes (10 minutes after)', async () => {
    const w = makeWorld();
    w.clock = START - 15 * MIN - 1;
    expect(await codeOf(view(w))).toBe('CHECKIN_NOT_OPEN');
    w.clock = START - 15 * MIN;
    expect(await codeOf(view(w))).toBe('OK');
    w.clock = START + 10 * MIN - 1;
    expect(await codeOf(view(w))).toBe('OK');
    w.clock = START + 10 * MIN;
    expect(await codeOf(view(w))).toBe('CHECKIN_CLOSED');
    w.clock = END;
    expect(await codeOf(view(w))).toBe('CHECKIN_CLOSED');
  });
});

describe('currentCode (2)', () => {
  it('shows no code for a worker with no slot, a checked-in worker, or an event that is not locked', async () => {
    const w = makeWorld();
    expect(await codeOf(view(w, ctxOf('h1', 'host'), 'w9'))).toBe('NOT_ASSIGNED');
    w.store.seed('orgs/o1/people/w9/booking/t1', emptyBooking());
    expect(await codeOf(view(w, ctxOf('h1', 'host'), 'w9'))).toBe('NOT_ASSIGNED');
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'checked_in' });
    expect(await codeOf(view(w))).toBe('ALREADY_CHECKED_IN');
    w.store.seed(slotPath(2), { ...w.store.at(slotPath(2)), state: 'no_show' });
    expect(await codeOf(view(w, ctxOf('h1', 'host'), 'w2'))).toBe('NOT_ASSIGNED');
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), status: 'changing' });
    expect(await codeOf(view(w))).toBe('CODE_INVALID');
  });

  it('stamps firstCodeShownAt once, on the first view, and audits every view', async () => {
    const w = makeWorld();
    await view(w);
    const first = w.store.at(checkinOf('w1'));
    expect(first?.['status']).toBe('pending');
    expect(first?.['firstCodeShownAt']).toBe(iso(w.clock));
    expect(first?.['updatedBy']).toBe('system');
    w.clock += 2 * MIN;
    await view(w);
    expect(w.store.at(checkinOf('w1'))?.['firstCodeShownAt']).toBe(iso(w.clock - 2 * MIN));
    const views = auditDocs(w.store).filter((a) => a['action'] === 'attendance.codeViewed');
    expect(views).toHaveLength(2);
    expect(views[0]).toMatchObject({
      actorId: 'h1',
      subjectIds: ['w1'],
      categories: ['attendance'],
    });
  });
});

describe('currentCode (3)', () => {
  it('[R-CHK-009] never stores, audits or emits the code', async () => {
    const w = makeWorld();
    const out = await view(w);
    const everything = JSON.stringify([
      auditDocs(w.store),
      eventDocs(w.store),
      w.store.at(checkinOf('w1')),
      [...w.store.docs.entries()],
    ]);
    expect(everything).not.toContain(out.code);
    expect(everything).not.toContain(out.qr);
  });

  it('refuses bad input and an unusable key before any read', async () => {
    const w = makeWorld();
    expect(await codeOf(currentCode('x', EVENT_PATH, 'w1', w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(currentCode(ctxOf('h1', 'host'), 'orgs/o1', 'w1', w.deps))).toBe(
      'INVALID_INPUT',
    );
    expect(await codeOf(view(w, ctxOf('h1', 'host'), '../x'))).toBe('INVALID_INPUT');
    w.keys = { current: { id: 'k', secret: new Uint8Array(4) } };
    expect(await codeOf(view(w))).toBe('KEY_INVALID');
    expect(w.attempts).toBe(0);
  });
});

describe('currentCode (4)', () => {
  it('fails closed on a malformed event, a missing window and a missing event', async () => {
    const w = makeWorld();
    w.store.seed(`${EVENT_PATH}`, { ...w.store.at(EVENT_PATH), endsAt: iso(START - 1) });
    expect(await codeOf(view(w))).toBe('RECORD_INVALID');
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), endsAt: iso(END), unitId: 'u2' });
    expect(await codeOf(view(w))).toBe('RECORD_INVALID');
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), unitId: 'u1' });
    w.store.seed('orgs/o1/units/u1/policies/current', { checkInWindow: -1 });
    expect(await codeOf(view(w))).toBe('RECORD_INVALID');
    w.store.seed('orgs/o1/units/u1/policies/current', {});
    expect(await codeOf(view(w))).toBe('RECORD_INVALID');
    expect(
      await codeOf(currentCode(ctxOf('h1', 'host'), EVENT_PATH.replace('e1', 'e9'), 'w1', w.deps)),
    ).toBe('INVALID_INPUT');
  });
});
