import { describe, expect, it } from 'vitest';
import { contest, correct } from './contest';
import { hostConfirm } from './host-confirm';
import { RECORDED, ask, decide, missed } from './testing.contest.fakes';
import { EVENT_PATH, MIN, checkinOf, codeOf, ctxOf, eventDocs, slotPath } from './testing.fakes';

describe('a host confirmation and an open request', () => {
  it('[R-CHK-021] a host confirmation closes the open request as moot, and a correction is then refused', async () => {
    const w = await missed();
    w.clock = RECORDED + 60 * MIN;
    await ask(w);
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'device_problem', w.deps);
    expect(w.store.at(checkinOf('w1'))).toMatchObject({
      status: 'present',
      method: 'host',
      correction: { outcome: 'moot', reasonCode: 'host_confirmed', decidedBy: 'h1' },
    });
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
    expect(await codeOf(decide(w))).toBe('NOT_CONTESTABLE');
    expect(eventDocs(w.store).some((e) => e['type'] === 'attendance.corrected')).toBe(false);
  });

  it('[R-CHK-021] a host confirmation with no open request leaves no decision behind', async () => {
    const w = await missed();
    w.clock = RECORDED + 60 * MIN;
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'no_device', w.deps);
    expect(w.store.at(checkinOf('w1'))?.['correction']).toBeNull();
    expect(await codeOf(contest(ctxOf('w1'), checkinOf('w1'), 'other', w.deps))).toBe(
      'NOT_CONTESTABLE',
    );
  });

  it('[R-CHK-021] after an admin correction, a host confirmation changes nothing', async () => {
    const w = await missed();
    await ask(w);
    const first = await decide(w, 'present');
    w.clock = RECORDED + 120 * MIN;
    const out = await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps);
    expect(out[0]?.existing).toBe(true);
    expect(w.store.at(checkinOf('w1'))?.['correction']).toEqual(first.correction);
    expect(correct).toBeDefined();
  });
});
