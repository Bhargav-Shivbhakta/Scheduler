import { useState } from 'react';
import { ApiError, toApiError } from '../api/errors';
import type { ContestReason, MySlot } from '../api/types';
import { useApp } from '../app/ctx';
import { fmt, S } from '../copy';
import type { Message } from './claim-flow';

export interface SlotActions {
  readonly asking: string | undefined;
  /** The slot whose "Add to calendar" sheet is open. */
  readonly adding: string | undefined;
  readonly setAdding: (slotPath: string | undefined) => void;
  /** The slot whose correction-reason sheet is open. */
  readonly correcting: string | undefined;
  readonly setCorrecting: (slotPath: string | undefined) => void;
  readonly busy: boolean;
  readonly message: Message | undefined;
  readonly notify: (text: string) => void;
  readonly ask: (slot: MySlot) => void;
  readonly keep: () => void;
  readonly drop: (slot: MySlot) => Promise<void>;
  readonly withdraw: (slot: MySlot) => Promise<void>;
  readonly correct: (slot: MySlot, reason: ContestReason) => Promise<void>;
}

function useRunner(reload: () => void) {
  const [asking, setAsking] = useState<string | undefined>(undefined);
  const [adding, setAdding] = useState<string | undefined>(undefined);
  const [correcting, setCorrecting] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | undefined>(undefined);
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      setMessage({ kind: 'ok', text: await work() });
      setAsking(undefined);
      setCorrecting(undefined);
      reload();
    } catch (e) {
      setMessage({ kind: 'error', text: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  };
  return {
    asking,
    setAsking,
    adding,
    setAdding,
    correcting,
    setCorrecting,
    busy,
    message,
    setMessage,
    run,
  };
}

/** The things a worker can do to a slot on My slots: drop, cancel a request, ask for a correction. */
export function useSlotActions(reload: () => void): SlotActions {
  const { api } = useApp();
  const r = useRunner(reload);
  return {
    asking: r.asking,
    adding: r.adding,
    setAdding: r.setAdding,
    correcting: r.correcting,
    setCorrecting: r.setCorrecting,
    busy: r.busy,
    message: r.message,
    notify: (text) => {
      r.setMessage({ kind: 'ok', text });
      reload();
    },
    ask: (slot) => r.setAsking(slot.slotPath),
    keep: () => r.setAsking(undefined),
    drop: (slot) =>
      r.run(async () => {
        const done = await api.drop(slot.slotPath);
        return fmt(done.late ? S.slots.droppedLate : S.slots.dropped, { title: slot.title });
      }),
    withdraw: (slot) =>
      r.run(async () => {
        await api.drop(slot.slotPath);
        return fmt(S.overcap.withdrawn, { title: slot.title });
      }),
    correct: (slot, reason) =>
      r.run(async () => {
        if (slot.noCheckin === undefined) throw new ApiError('SLOT_STATE');
        await api.contest(slot.noCheckin.checkinPath, reason);
        return fmt(S.slots.correctionSent, { title: slot.title });
      }),
  };
}
