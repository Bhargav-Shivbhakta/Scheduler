import { describe, expect, it } from 'vitest';
import { contest } from './contest';
import { EVENT_PATH, auditDocs, codeOf, ctxOf, eventDocs, iso, makeWorld } from './testing.fakes';
import { DAY, RECORDED, ask, missed, path } from './testing.contest.fakes';

describe('contest', () => {
  it('[R-CHK-021] the worker asks for a correction with a fixed reason; a due date is set; admins are told by event', async () => {
    const w = await missed();
    const out = await ask(w, 'host_did_not_confirm');
    expect(out.contest).toEqual({
      at: iso(w.clock),
      reasonCode: 'host_did_not_confirm',
      decideBy: iso(w.clock + 14 * DAY),
    });
    expect(out.status).toBe('no_check_in');
    expect(eventDocs(w.store).map((e) => e['type'])).toEqual([
      'attendance.noShow',
      'attendance.contested',
    ]);
    expect(eventDocs(w.store).at(-1)).toMatchObject({
      payload: { personId: 'w1', decideBy: iso(w.clock + 14 * DAY) },
    });
    expect(auditDocs(w.store).at(-1)).toMatchObject({
      action: 'attendance.contested',
      actorId: 'w1',
      reason: 'host_did_not_confirm',
    });
  });

  it('a second request changes nothing and returns the first', async () => {
    const w = await missed();
    const first = await ask(w);
    w.clock += DAY;
    expect(await ask(w, 'other')).toEqual(first);
    expect(eventDocs(w.store)).toHaveLength(2);
  });

  it('[R-CHK-021] is open for 21 days from the record and closed after (exact boundary)', async () => {
    const w = await missed();
    w.clock = RECORDED + 21 * DAY - 1;
    expect(await codeOf(ask(w))).toBe('OK');
    const late = await missed();
    late.clock = RECORDED + 21 * DAY;
    expect(await codeOf(ask(late))).toBe('WINDOW_CLOSED');
  });
});

describe('contest (2)', () => {
  it('only the person the record is about may ask; free-text and unknown reasons are refused', async () => {
    const w = await missed();
    expect(await codeOf(ask(w, 'was_present', ctxOf('w2')))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(ask(w, 'was_present', ctxOf('w1', 'worker', 'o2')))).toBe('NOT_AUTHORIZED');
    for (const bad of [null, '', 'I was sick', 'accommodation', 3])
      expect(await codeOf(ask(w, bad))).toBe('INVALID_INPUT');
  });

  it('nothing to correct on a present or pending record, and no such record', async () => {
    const w = makeWorld();
    w.clock = RECORDED;
    expect(await codeOf(contest(ctxOf('w1'), path(), 'other', w.deps))).toBe('NOT_CONTESTABLE');
    const base = {
      eventId: 'e1',
      personId: 'w1',
      unitId: 'u1',
      hostIds: ['h1'],
      method: null,
      at: null,
      hostConfirmedAt: null,
      confirmedBy: null,
      reasonCode: null,
      firstCodeShownAt: null,
      contest: null,
      correction: null,
      updatedAt: iso(RECORDED),
      updatedBy: 'system',
    };
    for (const status of ['pending', 'present']) {
      w.store.seed(path(), { ...base, status, at: status === 'present' ? iso(RECORDED) : null });
      expect(await codeOf(contest(ctxOf('w1'), path(), 'other', w.deps))).toBe('NOT_CONTESTABLE');
    }
  });
});

describe('contest (3)', () => {
  it('refuses a bad context or a path that is not a check-in', async () => {
    const w = makeWorld();
    expect(await codeOf(contest(ctxOf('w1'), EVENT_PATH, 'other', w.deps))).toBe('INVALID_INPUT');
    expect(await codeOf(contest('x', path(), 'other', w.deps))).toBe('INVALID_INPUT');
  });

  it('refuses a stored record whose copies disagree with its path', async () => {
    const w = await missed();
    w.store.seed(path(), { ...w.store.at(path()), unitId: 'u2' });
    expect(await codeOf(ask(w))).toBe('RECORD_INVALID');
    w.store.seed(path(), { ...w.store.at(path()), unitId: 'u1', status: 'maybe' });
    expect(await codeOf(ask(w))).toBe('RECORD_INVALID');
  });

  it('refuses a record with no time', async () => {
    const w = await missed();
    w.store.seed(path(), { ...w.store.at(path()), at: null });
    expect(await codeOf(ask(w))).toBe('NOT_CONTESTABLE');
  });
});
