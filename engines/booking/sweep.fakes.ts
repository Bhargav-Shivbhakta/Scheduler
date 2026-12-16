import { findStuckChanges } from '../calendar';
import { applyEventChange } from './change';
import { claimSlot } from './claim';
import type { BookingRuntime } from './ports';
import { cancelEventAs } from './checkin.fakes';
import { ctxOf, domainEventId, EVENT_PATH, makeWorld, slotPath } from './testing.fakes';

/** The consumer crashes after `okTransactions` transactions; a sweep two minutes later finishes. */
export async function crashThenSweep(okTransactions: number) {
  const w = makeWorld(['w1', 'w2'], 2);
  await claimSlot(ctxOf('w1'), slotPath(1), w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(2), w.runtime);
  const event = await cancelEventAs(w);
  const id = domainEventId(w.store, 'event.cancelling');
  let n = 0;
  const crashing: BookingRuntime = {
    ...w.runtime,
    transact: (fn) => {
      n += 1;
      if (n > okTransactions) return Promise.reject(new Error('crash'));
      return w.runtime.transact(fn);
    },
  };
  const first = await applyEventChange(EVENT_PATH, event.version, {
    ...crashing,
    domainEventId: id,
  }).catch((e: unknown) => e);
  const stored = w.store.at<{ status: string; changingSince: string }>(EVENT_PATH);
  const later = new Date(w.clock + 3 * 60_000);
  const stuck = findStuckChanges([{ path: EVENT_PATH, ...stored } as never], later, 2);
  const second = await applyEventChange(EVENT_PATH, event.version, {
    ...w.runtime,
    domainEventId: id,
  });
  return { w, first, second, stuck, version: event.version };
}
