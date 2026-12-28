import { useState } from 'react';
import { toApiError } from '../api/errors';
import type { MySlot, OverCapConfirm } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { fmt, S } from '../copy';
import { Button } from '../ds';
import { formatDateTime } from '../time';
import { OverCapFlow } from './OverCapFlow';

interface Props {
  readonly slot: MySlot;
  readonly tz: string;
  readonly onDone: (text: string) => void;
}

type Resolution = { choice: 'release' } | { choice: 'keep'; overCap: OverCapConfirm };

function useResolve(slot: MySlot, tz: string, onDone: (text: string) => void) {
  const { api } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const resolve = async (input: Resolution) => {
    setBusy(true);
    try {
      await api.resolveMove({ slotPath: slot.slotPath, ...input });
      const text = input.choice === 'release' ? S.overcap.released : S.overcap.sent;
      const time = formatDateTime(slot.move?.decideBy ?? slot.startsAt, tz);
      onDone(fmt(text, { title: slot.title, time }));
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, resolve };
}

/** After an admin move puts a shift over the limit: keep it (and ask) or release it (O-1). */
export function MoveChoice({ slot, tz, onDone }: Props) {
  const [asking, setAsking] = useState(false);
  const { busy, error, resolve } = useResolve(slot, tz, onDone);
  const move = slot.move;
  if (move === undefined) return null;
  return (
    <>
      {error === undefined ? null : <Notice kind="error">{error}</Notice>}
      {asking ? (
        <OverCapFlow
          title={slot.title}
          numbers={move.numbers}
          tz={tz}
          busy={busy}
          onSend={(overCap) => void resolve({ choice: 'keep', overCap })}
          onCancel={() => setAsking(false)}
        />
      ) : (
        <>
          <Button block disabled={busy} onClick={() => setAsking(true)}>
            {S.overcap.moveKeep}
          </Button>
          <Button
            variant="secondary"
            block
            disabled={busy}
            onClick={() => void resolve({ choice: 'release' })}
          >
            {S.overcap.moveRelease}
          </Button>
        </>
      )}
    </>
  );
}
