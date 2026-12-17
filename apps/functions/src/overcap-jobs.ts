import { sweepLapsedHolds } from '@scheduler/engine-booking';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { HOLD_SWEEP_SCHEDULE, SWEEP_SCHEDULE } from './booking-sweeper';
import { realBookingRuntime } from './booking-wiring';
import { realHeldSlotSource } from './hold-source';
import { sweepOverCap } from './overcap-handlers';
import { realOverCapSource } from './overcap-source';

/** Clears `held` on slots whose ordinary hold ran out, within a minute of its end (T-56, R-SRV-014). */
export const sweepLapsedHoldsJob = onSchedule(HOLD_SWEEP_SCHEDULE, async () => {
  const out = await sweepLapsedHolds(realHeldSlotSource(), realBookingRuntime());
  for (const f of out.failed) console.error('hold sweep: slot failed', f);
});

/** Expires over-20 requests at their time and sends the halfway reminder, every 5 minutes. */
export const sweepOverCapJob = onSchedule(SWEEP_SCHEDULE, async () => {
  await sweepOverCap(realOverCapSource(), realBookingRuntime());
});
