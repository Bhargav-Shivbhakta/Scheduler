import { useEffect, useId, useRef, useState } from 'react';
import type { MySlot } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useAction, useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { Button, TextField } from '../ds';
import { formatDateTime } from '../time';
import { codeProblem, openForCheckIn } from './checkin-model';
import { Scanner } from './Scan';
import { eventIdOf, fallbackText, type ScanFallback } from './scan-text';

function useCheckIn(slot: MySlot) {
  const { api, session } = useApp();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | undefined>(undefined);
  const action = useAction();
  const submit = async (value: string = code) => {
    const bad = codeProblem(value);
    setProblem(bad);
    if (bad !== undefined) return;
    const r = await action.run(() => api.checkIn(slot.eventPath, value));
    if (r === undefined) return;
    if (r.at === null) return setProblem(S.checkin.notDone);
    const when = formatDateTime(r.at, session.timeZone);
    setDone(fmt(S.checkin.done, { title: slot.title, when }));
  };
  const change = (value: string) => setCode(value.replace(/\D/g, '').slice(0, 6));
  return { code, change, setCode, problem, done, action, submit };
}

type View = 'pin' | 'scan';

function PinInput({
  c,
  busy,
  focusIt,
}: {
  readonly c: ReturnType<typeof useCheckIn>;
  readonly busy: boolean;
  readonly focusIt: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  // After the scanner hands over, the person lands in the PIN input (T-57).
  // An error is read with the field, so focus goes to it when one appears.
  useEffect(() => {
    if (focusIt || c.problem !== undefined) box.current?.querySelector('input')?.focus();
  }, [focusIt, c.problem]);
  return (
    <div ref={box} className="app-stack">
      <TextField
        label={S.checkin.field}
        help={S.checkin.help}
        error={c.problem}
        value={c.code}
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        onChange={(e) => c.change(e.target.value)}
      />
      <Button block disabled={busy} onClick={() => void c.submit()}>
        {busy ? S.checkin.checking : S.checkin.button}
      </Button>
    </div>
  );
}

/** Which way of entering the code is showing, and why the scanner handed over (P-47). */
function useEntry(c: ReturnType<typeof useCheckIn>) {
  const [view, setView] = useState<View>('pin');
  const [why, setWhy] = useState<string | undefined>(undefined);
  const [handedOver, setHandedOver] = useState(false);
  return {
    view,
    why,
    handedOver,
    startScan: () => {
      setWhy(undefined);
      setHandedOver(false);
      setView('scan');
    },
    toPin: (reason: ScanFallback) => {
      setWhy(fallbackText(reason));
      setHandedOver(true);
      setView('pin');
    },
    onCode: (code: string) => {
      c.setCode(code);
      setView('pin');
      void c.submit(code);
    },
  };
}

function CodeForm({ slot }: { readonly slot: MySlot }) {
  const c = useCheckIn(slot);
  const e = useEntry(c);
  const headId = useId();
  if (c.done !== undefined) return <Notice kind="ok">{c.done}</Notice>;
  return (
    <section className="sc-card" aria-labelledby={headId}>
      <h2 className="sc-heading" id={headId}>
        {slot.title}
      </h2>
      {e.why === undefined ? null : <Notice kind="info">{e.why}</Notice>}
      {c.action.error === undefined ? null : <Notice kind="error">{c.action.error.message}</Notice>}
      {e.view === 'scan' ? (
        <Scanner eventId={eventIdOf(slot.eventPath)} onCode={e.onCode} onFallback={e.toPin} />
      ) : (
        <>
          <PinInput c={c} busy={c.action.busy} focusIt={e.handedOver} />
          <Button variant="secondary" block onClick={e.startScan}>
            {S.checkin.scan}
          </Button>
        </>
      )}
    </section>
  );
}

export function CheckIn() {
  const { api, now } = useApp();
  const list = useLoad(api.listMine);
  if (list.data === undefined && list.error === undefined)
    return <p className="app-text">{S.app.loading}</p>;
  const slots = openForCheckIn(list.data?.slots ?? [], now());
  return (
    <>
      {list.error === undefined ? null : <Notice kind="error">{list.error.message}</Notice>}
      <p className="app-muted">{S.checkin.intro}</p>
      {slots.length === 0 && list.data !== undefined ? (
        <p className="app-text">{S.checkin.empty}</p>
      ) : null}
      {slots.map((s) => (
        <CodeForm key={s.slotPath} slot={s} />
      ))}
    </>
  );
}
