import type { CloseOutSource, DueWorker } from './close-out';
import { EVENT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';

/** Reads the fake store the way the real query does: assigned, not blocked, in slot order. */
export function storeSource(w: World): CloseOutSource {
  const slots = () =>
    w.store
      .paths(`${EVENT_PATH}/slots/`)
      .filter((p) => /\/s\d+$/.test(p))
      .map((p) => ({ p, slot: w.store.at(p) }));
  return {
    dueWorkers: (_by, after, limit) => {
      const open = slots().filter(
        ({ p, slot }) =>
          slot?.['state'] === 'assigned' &&
          slot['closeOutBlocked'] !== true &&
          Date.parse(slot['checkInClosesAt'] as string) <= Date.parse(_by) &&
          (after === undefined || p > after),
      );
      const page = open.slice(0, limit);
      const rows: DueWorker[] = page.map(({ p }) => ({
        eventPath: EVENT_PATH,
        personId: `w${p.slice(p.lastIndexOf('/') + 2)}`,
        slotPath: p,
      }));
      const last = page[page.length - 1];
      return Promise.resolve(
        page.length === limit && last !== undefined ? { rows, next: last.p } : { rows },
      );
    },
    blockedCount: () =>
      Promise.resolve(slots().filter(({ slot }) => slot?.['closeOutBlocked'] === true).length),
  };
}
