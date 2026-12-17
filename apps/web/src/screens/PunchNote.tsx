import { useEffect, useRef, useState } from 'react';
import type { MySlot } from '../api/types';
import { fmt, S } from '../copy';
import { Button } from '../ds';
import { punchNote } from './punch';

/** Shows "Copied" for a moment after a copy. The region exists first, so it is announced. */
export function useCopy(): { copied: boolean; copy: (text: string) => Promise<void> } {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 3000);
  };
  return { copied, copy };
}

/** The ready-made punch note for one slot, with a Copy button (P-48). Not a timesheet. */
export function PunchNote(props: {
  readonly slot: MySlot;
  readonly tz: string;
  /** Lists show the helper line once, above the notes. */
  readonly help?: boolean;
}) {
  const { slot, tz } = props;
  const { copied, copy } = useCopy();
  const note = punchNote(slot, tz);
  return (
    <div className="app-stack">
      <p className="app-url">{note}</p>
      {props.help === false ? null : <p className="app-muted">{S.punch.help}</p>}
      <Button
        variant="secondary"
        block
        aria-label={fmt(S.punch.copyLabel, { title: slot.title })}
        onClick={() => void copy(note)}
      >
        {S.punch.copy}
      </Button>
      <p className="app-toast" role="status">
        {copied ? S.punch.copied : ''}
      </p>
    </div>
  );
}
