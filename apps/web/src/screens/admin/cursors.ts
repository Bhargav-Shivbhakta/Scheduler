import { useState } from 'react';

/**
 * Paging by the server's cursors: going forward remembers the next cursor, going back drops it.
 * The cursors belong to one department, so they are forgotten when it changes (R-UX-084).
 */
export function useCursors(scope: string) {
  const [state, setState] = useState<{ scope: string; stack: readonly string[] }>({
    scope,
    stack: [],
  });
  const stack = state.scope === scope ? state.stack : [];
  return {
    page: stack.length,
    cursor: stack[stack.length - 1],
    go: (to: number, next: string | null) =>
      setState({
        scope,
        stack: to > stack.length ? (next === null ? stack : [...stack, next]) : stack.slice(0, to),
      }),
  };
}

/** The pager's "next page" number for a cursor answer: one more than this page, or none. */
export const nextPageOf = (page: number, next: string | null): number | null =>
  next === null ? null : page + 1;
