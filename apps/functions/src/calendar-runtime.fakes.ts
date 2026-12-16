import type { BookingPort, EventQueryPort, SlotPort } from '@scheduler/engine-calendar';
import type { CalendarHandlerDeps, CalendarRuntime } from './calendar-handlers';
import { MemoryRuntime } from './memory-runtime.fakes';

/** Calendar ports that only record what they were asked (the Booking engine does not exist yet). */
export class RecordingPorts {
  readonly calls: string[] = [];
  due: { path: string }[] = [];
  held: string[] = [];

  readonly slots: SlotPort = {
    createSlots: (_tx, path, n, _view, state) =>
      Promise.resolve(void this.calls.push(`${state}:${path}:${n}`)),
    openSlots: (_tx, path) => Promise.resolve(void this.calls.push(`open:${path}`)),
    copyEventToSlots: (_tx, path) => Promise.resolve(void this.calls.push(`copy:${path}`)),
  };
  readonly bookings: BookingPort = {
    replaceOwnBusy: (_tx, person, patterns) =>
      Promise.resolve(void this.calls.push(`busy:${person}:${patterns.length}`)),
    heldSlotsOverlapping: () => Promise.resolve(this.held),
  };
  readonly dueQuery: EventQueryPort = { dueForLock: () => Promise.resolve(this.due) };
}

/** A MemoryRuntime that also offers the calendar's list, delete and ports. */
export class CalendarMemoryRuntime extends MemoryRuntime implements CalendarRuntime {
  readonly ports = new RecordingPorts();

  override transact<T>(fn: (deps: CalendarHandlerDeps) => Promise<T>): Promise<T> {
    const removed: string[] = [];
    return super
      .transact((deps) =>
        fn({
          ...deps,
          tx: {
            ...deps.tx,
            delete: (path: string) => void removed.push(path),
            list: <D>(col: string) =>
              Promise.resolve(
                [...this.docs.entries()]
                  .filter(
                    ([p]) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'),
                  )
                  .map(([p, d]) => ({
                    id: p.slice(col.length + 1),
                    data: structuredClone(d) as D,
                  })),
              ),
          },
          slots: this.ports.slots,
          bookings: this.ports.bookings,
          due: this.ports.dueQuery,
        }),
      )
      .then((result) => {
        for (const path of removed) this.docs.delete(path);
        return result;
      });
  }
}
