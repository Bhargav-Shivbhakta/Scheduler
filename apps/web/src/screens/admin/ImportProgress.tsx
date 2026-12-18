import { useEffect, useState } from 'react';
import { useApp } from '../../app/ctx';
import { fmt, S } from '../../copy';

export const POLL_MS = 5_000;

/** Saving progress as a polite live region, read from the server at most every 5 seconds (IM-10, IM-11). */
export function ImportProgress(props: {
  readonly importPath: string;
  readonly onDone: () => void;
}) {
  const { api } = useApp();
  const [at, setAt] = useState<{ done: number; total: number } | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const poll = () =>
      api
        .call('imports.get', { importPath: props.importPath })
        .then((s) => {
          if (!live) return;
          setAt({ done: s.done, total: s.total });
          if (s.status === 'committed') props.onDone();
        })
        .catch(() => undefined);
    void poll();
    const id = setInterval(() => void poll(), POLL_MS);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [props.importPath]);
  return (
    <p className="app-text" role="status" aria-live="polite">
      {at === undefined
        ? S.admin.import.committing
        : fmt(S.admin.import.progress, {
            done: at.done.toLocaleString('en-US'),
            total: at.total.toLocaleString('en-US'),
          })}
    </p>
  );
}
