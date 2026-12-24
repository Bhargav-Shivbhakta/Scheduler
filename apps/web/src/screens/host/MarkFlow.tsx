import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CONFIRM_REASONS,
  type Assignee,
  type ConfirmReason,
  type HostEvent,
  type MarkRecord,
} from '../../api/types';
import type { Api } from '../../api/client';
import { toApiError } from '../../api/errors';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { HostError } from './YourTime';
import { useNow } from './host-hooks';
import { undoLeftMs } from './undo-model';

/** "{name} marked present. Undo" is one sentence; its last word is the button (P-54). */
export function splitUndo(text: string): readonly [string, string] {
  const at = text.lastIndexOf(' ');
  return [text.slice(0, at), text.slice(at + 1)];
}

interface SheetProps {
  readonly person: Assignee;
  readonly ev: HostEvent;
  readonly offline: boolean;
  readonly onDone: (r: MarkRecord) => void;
  /** The ISA checked in with their own code first: nothing was recorded by the host. */
  readonly onJustIn: () => void;
  readonly onClose: () => void;
}

function useSend(props: SheetProps, reason: ConfirmReason | '') {
  const action = useAction();
  const { api } = useApp();
  const send = async () => {
    if (reason === '') return;
    const input = {
      eventPath: props.ev.eventPath,
      personIds: [props.person.personId],
      reasonCode: reason,
    };
    const rec = (await action.run(() => api.markPresent(input)))?.records[0];
    if (rec === undefined) return;
    // The ISA got there first: the sheet closes and the page says so.
    if (rec.existing && rec.byCode) props.onJustIn();
    else props.onDone(rec);
  };
  return { action, send };
}

function MarkSheet(props: SheetProps) {
  const { session } = useApp();
  const { person, ev } = props;
  const [reason, setReason] = useState<ConfirmReason | ''>('');
  const { action, send } = useSend(props, reason);
  const name = person.displayName;
  return (
    <Sheet title={fmt(S.host.mark.title, { name })} onClose={props.onClose}>
      <p className="app-text">{fmt(S.host.mark.body, { name, exam: ev.title })}</p>
      <Choice
        legend={S.host.mark.legend}
        name="mark-reason"
        value={reason}
        options={CONFIRM_REASONS.map((r) => [r, S.host.mark.reasons[r]] as const)}
        onChange={setReason}
      />
      {action.error === undefined ? null : <HostError error={action.error} tz={session.timeZone} />}
      {props.offline ? <p className="app-muted">{S.host.mark.offline}</p> : null}
      <Button
        block
        disabled={reason === '' || action.busy || props.offline}
        onClick={() => void send()}
      >
        {action.busy ? S.app.saving : S.host.mark.confirm}
      </Button>
      <Button variant="secondary" block onClick={props.onClose}>
        {S.host.mark.cancel}
      </Button>
    </Sheet>
  );
}

function UndoBar(props: {
  readonly name: string;
  readonly record: MarkRecord;
  readonly busy: boolean;
  readonly onUndo: () => Promise<boolean>;
  readonly onEnd: (message?: string) => void;
}) {
  const now = useNow(250);
  const ref = useRef<HTMLDivElement>(null);
  const left = undoLeftMs(Date.parse(props.record.confirmedAt), now);
  const [text, label] = splitUndo(fmt(S.host.mark.undo, { name: props.name }));
  // Focus moves to Undo once; the bar ends by itself when the 10 seconds are up (R-UX-063).
  useEffect(() => ref.current?.querySelector('button')?.focus(), []);
  useEffect(() => {
    if (left === 0) props.onEnd();
  }, [left === 0]);
  return (
    <div className="app-undo" ref={ref}>
      <span className="app-text" role="status">
        {text} {S.host.mark.undoFor}
      </span>
      <Button
        variant="secondary"
        aria-label={fmt(S.host.mark.undoName, { name: props.name })}
        disabled={props.busy}
        onClick={() => void props.onUndo()}
      >
        {label}
      </Button>
    </div>
  );
}

type Done = { name: string; id: string; record: MarkRecord };

/**
 * The Undo button's outcome. "Undone" only when the server says it undid something; "too late"
 * only for UNDO_EXPIRED; any other refusal is told as itself and the bar stays while time remains.
 */
async function undoOutcome(
  api: Api,
  path: string,
  name: string,
  tz: string,
): Promise<{ readonly note: ReactNode; readonly over: boolean }> {
  try {
    const undone = await api.undoMark(path);
    const text = undone ? fmt(S.host.mark.undone, { name }) : S.host.mark.nothingToUndo;
    return { note: <Notice kind={undone ? 'ok' : 'info'}>{text}</Notice>, over: true };
  } catch (e) {
    const error = toApiError(e);
    if (error.code === 'UNDO_EXPIRED')
      return { note: <Notice kind="error">{S.host.mark.undoExpired}</Notice>, over: true };
    return { note: <HostError error={error} tz={tz} />, over: false };
  }
}

function useUndo(changed: () => void) {
  const { api, session } = useApp();
  const [done, setDone] = useState<Done | undefined>(undefined);
  const [note, setNote] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const backToRow = (id: string) =>
    window.setTimeout(() => document.getElementById(`row-${id}`)?.focus(), 0);
  const undo = async () => {
    if (done === undefined || busy) return false;
    setBusy(true);
    const out = await undoOutcome(api, done.record.checkinPath, done.name, session.timeZone);
    setBusy(false);
    setNote(out.note);
    if (!out.over) return false;
    setDone(undefined);
    changed();
    backToRow(done.id);
    return true;
  };
  const end = () => {
    if (done !== undefined) backToRow(done.id);
    setDone(undefined);
  };
  return { done, setDone, note, setNote, undo, end, busy };
}

/**
 * Mark present with its Undo bar. `open(person)` starts the sheet; `ui` is the sheet or the bar.
 * Focus returns to the person's row after Undo or when the bar ends (R-UX-063).
 */
// @rule R-UX-063
export function useMarkPresent(ev: HostEvent, offline: boolean, changed: () => void) {
  const [person, setPerson] = useState<Assignee | undefined>(undefined);
  const u = useUndo(changed);
  const finish = (p: Assignee, record: MarkRecord) => {
    u.setNote(null);
    u.setDone({ name: p.displayName, id: p.personId, record });
    setPerson(undefined);
    changed();
  };
  const justIn = (p: Assignee) => {
    u.setDone(undefined);
    u.setNote(<Notice kind="ok">{fmt(S.host.mark.justIn, { name: p.displayName })}</Notice>);
    setPerson(undefined);
    changed();
  };
  const ui = (
    <>
      {u.note}
      {person === undefined ? null : (
        <MarkSheet
          person={person}
          ev={ev}
          offline={offline}
          onClose={() => setPerson(undefined)}
          onDone={(record) => finish(person, record)}
          onJustIn={() => justIn(person)}
        />
      )}
      {u.done === undefined ? null : (
        <UndoBar
          name={u.done.name}
          record={u.done.record}
          busy={u.busy}
          onUndo={u.undo}
          onEnd={u.end}
        />
      )}
    </>
  );
  return { open: setPerson, ui };
}
