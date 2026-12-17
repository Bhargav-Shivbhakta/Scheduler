import { describe, expect, it } from 'vitest';
import { correct } from './contest';
import { ask, missed, path } from './testing.contest.fakes';
import {
  EVENT_PATH,
  checkinOf,
  codeOf,
  ctxOf,
  orgAdminCtx,
  seedMembership,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';

const decideAs = (w: World, who: Parameters<typeof correct>[0]) =>
  correct(who, path(), 'present', 'record_error', w.deps);

async function contested(): Promise<World> {
  const w = await missed();
  seedMembership(w.store, 'a1', ['unit_admin']);
  await ask(w);
  return w;
}

describe('who decides a request', () => {
  it('[R-CHK-021] a unit admin who is also a host of that event cannot decide', async () => {
    const w = await contested();
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'a1'] });
    expect(await codeOf(decideAs(w, ctxOf('a1', 'unit_admin')))).toBe('NOT_AUTHORIZED');
    expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
    expect(w.store.at(checkinOf('w1'))?.['correction']).toBeNull();
  });

  it('[R-CHK-021] the organization admin is refused while another unit admin could decide', async () => {
    const w = await contested();
    expect(await codeOf(decideAs(w, orgAdminCtx()))).toBe('NOT_AUTHORIZED');
    seedMembership(w.store, 'a2', ['unit_admin'], false);
    expect(await codeOf(decideAs(w, orgAdminCtx()))).toBe('NOT_AUTHORIZED');
  });

  it('[R-CHK-021] the organization admin decides when every unit admin is the host or the worker', async () => {
    const w = await contested();
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'a1'] });
    seedMembership(w.store, 'a2', ['host'], true);
    seedMembership(w.store, 'w1', ['worker', 'unit_admin']);
    expect(await codeOf(decideAs(w, orgAdminCtx()))).toBe('OK');
    expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
  });

  it('[R-CHK-021] an organization admin who is a host of the event cannot decide; a stranger cannot either', async () => {
    const w = await contested();
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'oa1'] });
    seedMembership(w.store, 'a1', ['unit_admin'], false);
    expect(await codeOf(decideAs(w, orgAdminCtx()))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(decideAs(w, { ...orgAdminCtx('x'), oa: false }))).toBe('NOT_AUTHORIZED');
  });
});

describe('who decides a request (2)', () => {
  it('[R-CHK-021] looks through more than one page, and refuses when it cannot finish in five', async () => {
    const w = await contested();
    for (let i = 0; i < 100; i += 1)
      seedMembership(w.store, `m${String(i).padStart(3, '0')}`, ['worker']);
    expect(await codeOf(decideAs(w, orgAdminCtx()))).toBe('NOT_AUTHORIZED');
    for (let i = 100; i < 520; i += 1) seedMembership(w.store, `m${i}`, ['worker']);
    seedMembership(w.store, 'zz9', ['unit_admin']);
    seedMembership(w.store, 'a1', ['worker']);
    expect(await codeOf(decideAs(w, orgAdminCtx()))).toBe('DECIDER_UNKNOWN');
    expect(w.store.at(slotPath(1))?.['state']).toBe('no_show');
    expect(w.store.at(checkinOf('w1'))?.['correction']).toBeNull();
  });
});
