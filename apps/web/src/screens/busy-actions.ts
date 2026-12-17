import { useEffect, useRef, useState } from 'react';
import type { BusyBlock, BusyInput } from '../api/types';
import { useApp } from '../app/ctx';
import { useAction, useLoad, type Action, type Loaded } from '../app/hooks';
import { S } from '../copy';
import { parseBusy, stripId, type BusyForm } from './busy-model';
import type { Message } from './claim-flow';

const UNDO_MS = 10_000;

export interface BusyActions {
  readonly list: Loaded<{ readonly blocks: readonly BusyBlock[] }>;
  readonly action: Action;
  readonly note: Message | undefined;
  readonly undo: BusyInput | undefined;
  readonly add: (form: BusyForm) => Promise<void>;
  readonly remove: (block: BusyBlock) => Promise<void>;
  readonly restore: () => Promise<void>;
}

/** Add, remove and undo for busy times. A removal can be undone for 10 seconds (R-UX-010). */
// @rule R-UX-010
export function useBusy(): BusyActions {
  const { api, session } = useApp();
  const list = useLoad(api.busyList);
  const action = useAction();
  const [note, setNote] = useState<Message | undefined>(undefined);
  const [undo, setUndo] = useState<BusyInput | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const add = async (form: BusyForm) => {
    const parsed = parseBusy(form, session.timeZone);
    if ('problem' in parsed) return setNote({ kind: 'error', text: parsed.problem });
    const r = await action.run(() => api.busyAdd(parsed.input));
    if (r === undefined) return;
    const text = r.overlapsHeldSlot ? S.busy.addedWarn : S.busy.added;
    setNote({ kind: r.overlapsHeldSlot ? 'info' : 'ok', text });
    list.reload();
  };
  const remove = async (block: BusyBlock) => {
    if ((await action.run(() => api.busyRemove(block.id))) === undefined) return;
    setNote({ kind: 'ok', text: S.busy.removed });
    setUndo(stripId(block));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setUndo(undefined), UNDO_MS);
    list.reload();
  };
  const restore = async () => {
    if (undo === undefined || (await action.run(() => api.busyAdd(undo))) === undefined) return;
    setUndo(undefined);
    setNote({ kind: 'ok', text: S.busy.restored });
    list.reload();
  };
  return { list, action, note, undo, add, remove, restore };
}
