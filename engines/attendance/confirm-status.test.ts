import { describe, expect, it } from 'vitest';
import { hostConfirm } from './host-confirm';
import { EVENT_PATH, codeOf, ctxOf, makeWorld } from './testing.fakes';

const confirmWith = async (status: string) => {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), status });
  return codeOf(hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps));
};

describe('host confirmation by event status', () => {
  it('[R-CHK-014] works only on locked or completed events', async () => {
    expect(await confirmWith('locked')).toBe('OK');
    expect(await confirmWith('completed')).toBe('OK');
  });

  it('[R-CHK-014] is refused on scheduled, changing and cancelled events', async () => {
    for (const status of ['scheduled', 'changing', 'cancelled'])
      expect(await confirmWith(status), status).toBe('WINDOW_CLOSED');
  });
});
