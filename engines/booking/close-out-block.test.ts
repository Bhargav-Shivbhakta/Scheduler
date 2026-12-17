import { describe, expect, it } from 'vitest';
import { MAX_CLOSE_OUT_ATTEMPTS, noteCloseOutFailure } from './close-out-block';
import { claimSlot } from './claim';
import { codeOf, ctxOf, makeWorld, slotPath } from './testing.fakes';
import type { World } from './testing.fakes';

const note = (w: World, path = slotPath(1)) =>
  w.runtime.transact((s) => noteCloseOutFailure(s.tx, path, s.now));

async function claimed(): Promise<World> {
  const w = makeWorld(['w1'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  return w;
}

describe('noteCloseOutFailure', () => {
  it('counts attempts and flags the slot at the third, keeping its other fields', async () => {
    const w = await claimed();
    const before = w.store.at(slotPath(1));
    expect(await note(w)).toEqual({ attempts: 1, blocked: false });
    expect(await note(w)).toEqual({ attempts: 2, blocked: false });
    expect(await note(w)).toEqual({ attempts: MAX_CLOSE_OUT_ATTEMPTS, blocked: true });
    expect(w.store.at(slotPath(1))).toMatchObject({
      state: 'assigned',
      closeOutAttempts: 3,
      closeOutBlocked: true,
      version: Number(before?.['version']) + 3,
      updatedBy: 'system',
    });
    expect(w.store.at(slotPath(1))?.['assigneeId']).toBeUndefined();
  });

  it('works on a slot that fails validation, and restarts a bad counter at one', async () => {
    const w = await claimed();
    w.store.seed(slotPath(1), { state: 'assigned', closeOutAttempts: -4 });
    expect(await note(w)).toEqual({ attempts: 1, blocked: false });
    expect(w.store.at(slotPath(1))?.['version']).toBe(1);
  });

  it('does nothing for a slot that is gone or no longer assigned, and refuses a bad path', async () => {
    const w = await claimed();
    expect(await note(w, slotPath(2))).toBeUndefined();
    w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'no_show' });
    expect(await note(w)).toBeUndefined();
    expect(await codeOf(note(w, 'orgs/o1/people/w1'))).toBe('INVALID_INPUT');
  });
});
