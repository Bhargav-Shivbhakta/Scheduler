import { expect, it } from 'vitest';
import { claimSlot } from './claim';
import { processSlot } from './change-slot';
import { cancelWithCheckedIn } from './checkin.fakes';
import {
  bookingOf,
  ctxOf,
  DAY,
  EVENT_PATH,
  seedEvent,
  slotPath,
  START,
  trailDocs,
} from './testing.fakes';

it('[R-EXM-037] a retry after a crash does not alert twice, and other bookings stay as they were', async () => {
  const { w } = await cancelWithCheckedIn();
  seedEvent(w.store, 'e2', START + 7 * DAY);
  await claimSlot(ctxOf('w1'), slotPath(1, 'e2'), w.runtime);
  const version = w.store.at<{ version: number }>(EVENT_PATH)?.version as number;
  const step = () => w.runtime.transact((s) => processSlot(s, slotPath(1), version));
  expect(await step()).toBe('kept');
  expect(await step()).toBe('skipped');
  const kept = trailDocs(w.store).events.filter((e) => e['type'] === 'booking.changeKeptCheckedIn');
  expect(kept).toHaveLength(1);
  const rec = w.store.at<{ assignments: { slotPath: string; eventVersion: number }[] }>(
    bookingOf('w1'),
  );
  expect(rec?.assignments.find((a) => a.slotPath === slotPath(1, 'e2'))?.eventVersion).toBe(3);
  expect(rec?.assignments.find((a) => a.slotPath === slotPath(1))?.eventVersion).toBe(version);
});
