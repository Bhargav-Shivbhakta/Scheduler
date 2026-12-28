import { expect, it } from 'vitest';
import { capsScenario } from './caps.fakes';
import { assignmentOf, trailDocs } from './testing.fakes';

it('[R-EXM-036] a move never releases a worker for the weekly or daily claim cap', async () => {
  const { w, result } = await capsScenario();
  expect(result).toMatchObject({ outcome: 'completed', released: 0, moved: 1 });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
});

it('[R-EXM-039] at the claim cap and over the hard limit, a move still releases with an hours reason', async () => {
  const { w, result } = await capsScenario(3_600_000, 100);
  expect(result).toMatchObject({ outcome: 'completed', released: 1, moved: 0 });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
  const out = trailDocs(w.store).audit.find((a) => a['action'] === 'slot.unassigned');
  expect(out).toMatchObject({ reason: 'hours_limit' });
});
