import { expect, it } from 'vitest';
import { capsScenario } from './caps.fakes';
import { NOW, START, trailDocs } from './testing.fakes';

const noticeOfMove = (w: Parameters<typeof trailDocs>[0]) =>
  trailDocs(w).events.find((e) => e['type'] === 'slot.moved')?.['payload'] as {
    noticeMinutes: number;
  };

it('[R-EXM-018] notice counts from the earlier of the old and the new start', async () => {
  const later = await capsScenario(2 * 3_600_000);
  expect(noticeOfMove(later.w.store).noticeMinutes).toBe(Math.floor((START - NOW) / 60_000));
  const earlier = await capsScenario(-2 * 3_600_000);
  expect(noticeOfMove(earlier.w.store).noticeMinutes).toBe(
    Math.floor((START - 2 * 3_600_000 - NOW) / 60_000),
  );
});
