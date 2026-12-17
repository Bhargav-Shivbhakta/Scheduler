import { describe, expect, it } from 'vitest';
import { currentCode } from './current-code';
import { hostConfirm } from './host-confirm';
import { EVENT_PATH, ctxRoles, codeOf, makeWorld, slotPath, checkinOf } from './testing.fakes';
import type { World } from './testing.fakes';

/** w1 claimed a slot, and was added to the event's hosts afterwards. */
function hostAndWorker(): World {
  const w = makeWorld();
  w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'w1'] });
  return w;
}
const both = ctxRoles('w1', ['worker', 'host']);

describe('a person who is both worker and host of the event', () => {
  it("[R-CHK-010] cannot ask for their own code, but can still ask for a colleague's", async () => {
    const w = hostAndWorker();
    expect(await codeOf(currentCode(both, EVENT_PATH, 'w1', w.deps))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(currentCode(both, EVENT_PATH, 'w2', w.deps))).toBe('OK');
    expect(w.store.at(checkinOf('w1'))).toBeUndefined();
  });

  it('[R-CHK-014] cannot mark themself present, and the whole call is refused', async () => {
    const w = hostAndWorker();
    const confirm = (people: string[]) => hostConfirm(both, EVENT_PATH, people, 'other', w.deps);
    expect(await codeOf(confirm(['w1']))).toBe('NOT_AUTHORIZED');
    expect(await codeOf(confirm(['w2', 'w1']))).toBe('NOT_AUTHORIZED');
    expect(w.store.at(slotPath(2))?.['state']).toBe('assigned');
    expect(await codeOf(confirm(['w2']))).toBe('OK');
  });
});
