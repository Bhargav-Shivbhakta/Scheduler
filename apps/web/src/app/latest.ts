/**
 * Keeps only the newest answer: each request takes a ticket, and an answer is used only if its
 * ticket is still the newest (R-UX-091). A slow answer for the unit or week left behind is dropped.
 */
export interface Latest {
  readonly next: () => number;
  readonly isCurrent: (ticket: number) => boolean;
}

// @rule R-UX-084
export function createLatest(): Latest {
  let newest = 0;
  return {
    next: () => (newest += 1),
    isCurrent: (ticket) => ticket === newest,
  };
}

/** Data belongs to the key it was loaded for; under any other key there is none to show. */
export function dataFor<T>(
  loaded: { readonly key: string | undefined; readonly data?: T },
  key: string | undefined,
): T | undefined {
  return loaded.key === key ? loaded.data : undefined;
}

/** One action in flight at a time: a second tap while one is running is ignored, not queued (R-UX-084). */
// @rule R-UX-084
export function createSingleFlight() {
  let busy = false;
  return {
    start: (): boolean => {
      if (busy) return false;
      busy = true;
      return true;
    },
    finish: (): void => {
      busy = false;
    },
  };
}
