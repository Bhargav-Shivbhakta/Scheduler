import { expect, it } from 'vitest';
import { capsScenario } from './caps.fakes';
import { assignmentOf } from './testing.fakes';

it('[R-EXM-036] a move never releases a worker for the weekly or daily claim cap', async () => {
  const { w, result } = await capsScenario();
  expect(result).toMatchObject({ outcome: 'completed', released: 0, moved: 1 });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
});

it('[R-EXM-039] the recheck ignores claim caps, so the hour limits decide', async () => {
  const { w, result } = await capsScenario(3_600_000, 100);
  expect(result).toMatchObject({ released: 1, moved: 0 });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: null });
});
