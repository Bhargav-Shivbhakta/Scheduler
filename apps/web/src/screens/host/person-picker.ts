import { useEffect, useState } from 'react';
import type { Assignee } from '../../api/types';

const JUST_IN_MS = 3_000;

export function usePersonPicker(people: readonly Assignee[]) {
  const waiting = people.filter((p) => p.status === 'assigned');
  const [id, setId] = useState<string | undefined>(undefined);
  const [justIn, setJustIn] = useState<Assignee | undefined>(undefined);
  const current = people.find((p) => p.personId === id) ?? waiting[0];
  // Hold on the person shown, so their own check-in can be seen before the screen moves on.
  useEffect(() => {
    if (id === undefined && waiting[0] !== undefined) setId(waiting[0].personId);
  }, [id, waiting[0]?.personId]);
  // When the current ISA checks in, say so for 3 s and move to the next one (PC-11).
  useEffect(() => {
    if (current === undefined || current.status !== 'checked_in') return undefined;
    setJustIn(current);
    const timer = window.setTimeout(() => {
      setJustIn(undefined);
      setId(waiting[0]?.personId);
    }, JUST_IN_MS);
    return () => window.clearTimeout(timer);
  }, [current?.personId, current?.status]);
  const step = (by: number) => {
    if (waiting.length === 0) return;
    const at = waiting.findIndex((p) => p.personId === current?.personId);
    const next = waiting[(at + by + waiting.length) % waiting.length];
    setId(next?.personId);
  };
  return { current, waiting, justIn, step };
}
