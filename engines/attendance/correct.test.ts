import { describe, expect, it } from 'vitest';
import { correct } from './contest';
import {} from './no-check-in';
import { EVENT_PATH, auditDocs, codeOf, ctxOf, eventDocs, iso, slotPath } from './testing.fakes';
import { DAY, ask, decide, missed, path } from './testing.contest.fakes';

describe('correct', () => {
  it('[R-CHK-021] present: the slot returns to checked_in, the record becomes present, and Hours hears of it by event', async () => {
    const w = await missed();
    await ask(w);
    w.clock += DAY;
    const out = await decide(w, 'present', 'record_error');
    expect(out).toMatchObject({
      status: 'present',
      method: 'correction',
      correction: {
        outcome: 'present',
        reasonCode: 'record_error',
        decidedBy: 'a1',
        at: iso(w.clock),
      },
    });
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'checked_in', version: 4 });
    expect(eventDocs(w.store).at(-1)).toMatchObject({
      type: 'attendance.corrected',
      payload: { personId: 'w1', outcome: 'present', path: path(), eventPath: EVENT_PATH },
    });
    expect(auditDocs(w.store).at(-1)).toMatchObject({
      action: 'attendance.corrected',
      actorId: 'a1',
      reason: 'record_error',
      subjectIds: ['w1'],
    });
  });
});

describe('correct (2)', () => {
  it('upheld: the record stays as it was, the request is closed and the slot is left alone', async () => {
    const w = await missed();
    await ask(w);
    const out = await decide(w, 'upheld', 'no_evidence');
    expect(out).toMatchObject({
      status: 'no_check_in',
      method: null,
      correction: { outcome: 'upheld' },
    });
    expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
  });

  it('decides once: the same decision again changes nothing, a different one is refused', async () => {
    const w = await missed();
    await ask(w);
    const first = await decide(w, 'present');
    expect(await decide(w, 'present', 'record_error')).toEqual(first);
    expect(await codeOf(decide(w, 'upheld'))).toBe('ALREADY_DECIDED');
    expect(eventDocs(w.store).filter((e) => e['type'] === 'attendance.corrected')).toHaveLength(1);
  });

  it('[R-CHK-021] an admin who is the worker cannot decide their own record; others need the admin role of this unit', async () => {
    const w = await missed();
    await ask(w);
    expect(await codeOf(decide(w, 'present', 'host_statement', ctxOf('w1', 'unit_admin')))).toBe(
      'NOT_AUTHORIZED',
    );
    for (const who of [
      ctxOf('h1', 'host'),
      ctxOf('w2', 'worker'),
      ctxOf('a1', 'unit_admin', 'o2'),
      ctxOf('a1', 'unit_admin', 'o1', 'u2'),
    ])
      expect(await codeOf(decide(w, 'present', 'host_statement', who))).toBe('NOT_AUTHORIZED');
    expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
  });
});

describe('correct (3)', () => {
  it('needs a request first, and fixed codes only', async () => {
    const w = await missed();
    expect(await codeOf(decide(w))).toBe('NOT_CONTESTABLE');
    await ask(w);
    for (const [o, r] of [
      ['maybe', 'record_error'],
      ['present', 'because'],
      [null, 'record_error'],
      ['present', null],
    ] as const)
      expect(await codeOf(decide(w, o, r))).toBe('INVALID_INPUT');
    w.store.docs.delete(path());
    expect(await codeOf(decide(w))).toBe('NOT_CONTESTABLE');
    expect(await codeOf(correct('x', path(), 'present', 'record_error', w.deps))).toBe(
      'INVALID_INPUT',
    );
  });

  it('fails if the worker no longer holds the slot', async () => {
    const w = await missed();
    await ask(w);
    w.store.seed(`${slotPath(1)}/private/assignment`, {
      assigneeId: null,
      hostIds: ['h1'],
      claimedAt: null,
      holdBy: null,
    });
    expect(await codeOf(decide(w))).toBe('NOT_ASSIGNED');
  });
});
