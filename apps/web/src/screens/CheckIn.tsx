import { useId, useState } from 'react';
import type { MySlot } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useAction, useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { Button, TextField } from '../ds';
import { formatDateTime } from '../time';
import { codeProblem, openForCheckIn } from './checkin-model';
import { ScanButton } from './Scan';

function useCheckIn(slot: MySlot) {
  const { api, session } = useApp();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | undefined>(undefined);
  const action = useAction();
  const submit = async () => {
    const bad = codeProblem(code);
    setProblem(bad);
    if (bad !== undefined) return;
    const r = await action.run(() => api.checkIn(slot.eventPath, code));
    if (r === undefined) return;
    const when = formatDateTime(r.checkedInAt, session.timeZone);
    setDone(fmt(S.checkin.done, { title: slot.title, when }));
  };
  const change = (value: string) => setCode(value.replace(/\D/g, '').slice(0, 6));
  return { code, change, setCode, problem, done, action, submit };
}

function CodeForm({ slot }: { readonly slot: MySlot }) {
  const c = useCheckIn(slot);
  const headId = useId();
  if (c.done !== undefined) return <Notice kind="ok">{c.done}</Notice>;
  return (
    <section className="sc-card" aria-labelledby={headId}>
      <h2 className="sc-heading" id={headId}>
        {slot.title}
      </h2>
      {c.problem === undefined ? null : <Notice kind="error">{c.problem}</Notice>}
      {c.action.error === undefined ? null : <Notice kind="error">{c.action.error.message}</Notice>}
      <TextField
        label={S.checkin.field}
        help={S.checkin.help}
        value={c.code}
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        aria-invalid={c.problem === undefined ? undefined : 'true'}
        onChange={(e) => c.change(e.target.value)}
      />
      <Button block disabled={c.action.busy} onClick={() => void c.submit()}>
        {c.action.busy ? S.checkin.checking : S.checkin.button}
      </Button>
      <ScanButton onCode={c.setCode} />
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
