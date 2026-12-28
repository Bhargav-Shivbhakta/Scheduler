import { expect, it } from 'vitest';
import { cancelWithCheckedIn } from './checkin.fakes';
import { assignmentOf, EVENT_PATH, slotPath, trailDocs } from './testing.fakes';

it('[R-EXM-037] [R-CLM-034] a cancel keeps the checked-in slot, releases the rest, alerts once and completes', async () => {
  const { w, run } = await cancelWithCheckedIn();
  expect(await run()).toMatchObject({ outcome: 'completed', released: 1, kept: 1 });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'checked_in' });
  expect(w.store.at(assignmentOf(1))).toMatchObject({ assigneeId: 'w1' });
  expect(w.store.at(slotPath(2))).toMatchObject({ state: 'cancelled' });
  expect(w.store.at(EVENT_PATH)).toMatchObject({ status: 'cancelled' });
  const kept = () =>
    trailDocs(w.store).events.filter((e) => e['type'] === 'booking.changeKeptCheckedIn');
  expect(kept()).toHaveLength(1);
  expect(await run()).toMatchObject({ outcome: 'skipped' });
  expect(kept()).toHaveLength(1);
});
