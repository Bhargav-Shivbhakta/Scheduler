import { describe, expect, it } from 'vitest';
import { claimSlot } from './claim';
import { releaseSlot } from './release';
import {
  assignmentOf,
  bookingOf,
  codeOf,
  ctxOf,
  ledgerOf,
  makeWorld,
  slotPath,
  trailDocs,
  UNIT_PATH,
} from './testing.fakes';

const [w1, w2] = [ctxOf('w1'), ctxOf('w2')];

describe('claim then drop, through the real functions in one fake store', () => {
  it('[R-CLM-013] [R-CLM-020] the first claim wins; the slot is assigned with a new version and claimedAt', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    await claimSlot(w1, slotPath(1), w.runtime);
    expect(await codeOf(claimSlot(w2, slotPath(1), w.runtime))).toBe('SLOT_TAKEN');
    expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned', version: 2 });
    expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
    expect(typeof w.store.at<{ claimedAt: unknown }>(assignmentOf(1))?.claimedAt).toBe('string');
  });

  it('[R-CLM-019] claiming again returns the same assignment and writes nothing', async () => {
    const w = makeWorld(['w1'], 1);
    const first = await claimSlot(w1, slotPath(1), w.runtime);
    const commits = w.store.commits.length;
    const again = await claimSlot(w1, slotPath(1), w.runtime);
    expect(again).toMatchObject({ slotPath: first.slotPath, state: 'assigned', existing: true });
    expect(w.store.commits.length).toBe(commits);
  });

  it('[R-DRP-004] [R-DRP-010] [R-HRS-016] a drop reduces booking and ledger and stores one drop record', async () => {
    const w = makeWorld(['w1'], 1);
    await claimSlot(w1, slotPath(1), w.runtime);
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 90 });
    await releaseSlot(w1, slotPath(1), w.runtime);
    expect(w.store.at(bookingOf('w1'))).toMatchObject({ assignments: [] });
    expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0, entries: [] });
    const drops = w.store.paths(`${UNIT_PATH}/drops/`);
    expect(drops).toHaveLength(1);
    expect(w.store.at(drops[0] as string)).toMatchObject({ personId: 'w1', late: false });
    expect(trailDocs(w.store).audit.map((a) => a['action'])).toContain('slot.released');
  });

  it('[R-DRP-011] dropping a slot you no longer hold returns its state and writes nothing', async () => {
    const w = makeWorld(['w1', 'w2'], 1);
    await claimSlot(w1, slotPath(1), w.runtime);
    await releaseSlot(w1, slotPath(1), w.runtime);
    await claimSlot(w2, slotPath(1), w.runtime);
    const commits = w.store.commits.length;
    const r = await releaseSlot(w1, slotPath(1), w.runtime);
    expect(r).toMatchObject({ state: 'assigned' });
    expect(w.store.commits.length).toBe(commits);
  });
});
