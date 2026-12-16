import { expect, it } from 'vitest';
import { capsScenario } from './caps.fakes';
import { assignmentOf } from './testing.fakes';

it('[R-EXM-036] a move never releases a worker for the weekly or daily claim cap', async () => {
  const { w, result } = await capsScenario();
  expect(result).toMatchObject({ outcome: 'completed', released: 0, moved: 1 });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
});
