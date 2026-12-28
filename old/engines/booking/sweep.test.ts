import { expect, it } from 'vitest';
import { crashThenSweep } from './sweep.fakes';
import { assignmentOf, EVENT_PATH, ledgerOf, slotPath, trailDocs } from './testing.fakes';

it('[R-EXM-038] a crash half way is found by the sweep and finished exactly once', async () => {
  const { w, first, second, stuck } = await crashThenSweep(2);
  expect(first).toBeInstanceOf(Error);
  expect(stuck).toHaveLength(1);
  expect(second).toMatchObject({ outcome: 'completed' });
  expect(w.store.at(EVENT_PATH)).toMatchObject({ status: 'cancelled' });
  for (const n of [1, 2]) {
    expect(w.store.at(slotPath(n))).toMatchObject({ state: 'cancelled' });
    expect(w.store.at(assignmentOf(n))).toMatchObject({ assigneeId: null });
  }
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0 });
  expect(w.store.at(ledgerOf('w2'))).toMatchObject({ workMinutes: 0 });
  const released = trailDocs(w.store).audit.filter((a) => a['action'] === 'slot.unassigned');
  expect(released).toHaveLength(2);
  expect(w.store.paths('orgs/o1/consumerMarks/')).toHaveLength(1);
});
