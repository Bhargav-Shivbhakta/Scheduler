import { useId, useState } from 'react';
import { toApiError } from '../api/errors';
import type { MySlot } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { Button, StatusBadge } from '../ds';
import { formatDateTime, formatRange } from '../time';
import { DropPanel } from './DropPanel';
import type { Message } from './claim-flow';

function Status({ slot, tz }: { readonly slot: MySlot; readonly tz: string }) {
  if (slot.state === 'checked_in') return <StatusBadge status="checked-in" />;
  if (slot.state === 'assigned') return <StatusBadge status="assigned" />;
  if (slot.state === 'held' && slot.holdUntil !== undefined) {
    return (
      <p className="app-muted">{fmt(S.slots.held, { time: formatDateTime(slot.holdUntil, tz) })}</p>
    );
  }
  const request = slot.request;
  if (request === undefined) return null;
  const text = request.approvable ? S.slots.requested : S.slots.notApprovable;
  return <p className="app-muted">{fmt(text, { time: formatDateTime(request.expiresAt, tz) })}</p>;
}

interface CardProps {
  readonly slot: MySlot;
  readonly tz: string;
  readonly late: boolean;
  readonly open: boolean;
  readonly busy: boolean;
  readonly onAsk: () => void;
  readonly onDrop: () => void;
  readonly onKeep: () => void;
}

function SlotRow({ slot, tz, late, open, busy, onAsk, onDrop, onKeep }: CardProps) {
  const headId = useId();
  const droppable = slot.state === 'assigned' || slot.state === 'held';
  return (
    <article className="sc-card" aria-labelledby={headId}>
      <div className="sc-card__head">
        <h3 className="sc-card__title" id={headId}>
          {slot.title}
        </h3>
      </div>
      <p className="sc-card__meta">{formatRange(slot.startsAt, slot.endsAt, tz)}</p>
      <p className="sc-card__meta">{slot.room}</p>
      <Status slot={slot} tz={tz} />
      {open ? (
        <DropPanel
          title={slot.title}
          late={late}
          busy={busy}
          onConfirm={onDrop}
          onCancel={onKeep}
        />
      ) : droppable ? (
        <Button
          variant="secondary"
          block
          aria-label={fmt(S.slots.dropLabel, { title: slot.title })}
          onClick={onAsk}
        >
          {S.slots.drop}
        </Button>
      ) : null}
    </article>
  );
}

function useDrop(reload: () => void) {
  const { api } = useApp();
  const [asking, setAsking] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | undefined>(undefined);
  const drop = async (slot: MySlot) => {
    setBusy(true);
    try {
      const r = await api.drop(slot.slotPath);
      const text = r.late ? S.slots.droppedLate : S.slots.dropped;
      setMessage({ kind: 'ok', text: fmt(text, { title: slot.title }) });
      setAsking(undefined);
      reload();
    } catch (e) {
      setMessage({ kind: 'error', text: toApiError(e).message });
    } finally {
      setBusy(false);
    }
  };
  return { asking, setAsking, busy, message, drop };
}

// @rule R-UX-016
export function MySlots() {
  const { api, session, now } = useApp();
  const list = useLoad(api.listMine);
  const d = useDrop(list.reload);
  if (list.data === undefined && list.error === undefined) {
    return <p className="app-text">{S.app.loading}</p>;
  }
  const slots = list.data?.slots ?? [];
  return (
    <>
      {list.error === undefined ? null : <Notice kind="error">{list.error.message}</Notice>}
      {d.message === undefined ? null : <Notice kind={d.message.kind}>{d.message.text}</Notice>}
      {list.data !== undefined && slots.length === 0 ? (
        <p className="app-text">{S.slots.empty}</p>
      ) : null}
      {slots.map((s) => (
        <SlotRow
          key={s.slotPath}
          slot={s}
          tz={session.timeZone}
          late={now() >= Date.parse(s.lateFrom)}
          open={d.asking === s.slotPath}
          busy={d.busy}
          onAsk={() => d.setAsking(s.slotPath)}
          onDrop={() => void d.drop(s)}
          onKeep={() => d.setAsking(undefined)}
        />
      ))}
    </>
  );
}
