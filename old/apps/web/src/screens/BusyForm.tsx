import { useState } from 'react';
import { S } from '../copy';
import { Button, TextField } from '../ds';
import type { BusyForm as Form } from './busy-model';

interface Props {
  readonly busy: boolean;
  readonly onAdd: (form: Form) => void;
}

const EMPTY: Form = { kind: 'once', date: '', weekday: '1', start: '', end: '' };

function KindPicker({
  kind,
  onChange,
}: {
  readonly kind: Form['kind'];
  readonly onChange: (k: Form['kind']) => void;
}) {
  return (
    <fieldset className="app-fieldset">
      <legend>{S.busy.add}</legend>
      {(['once', 'weekly'] as const).map((k) => (
        <label key={k} className="app-radio">
          <input type="radio" name="busy-kind" checked={kind === k} onChange={() => onChange(k)} />
          <span>{k === 'once' ? S.busy.kindOnce : S.busy.kindWeekly}</span>
        </label>
      ))}
    </fieldset>
  );
}

function DayPicker({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (v: string) => void;
}) {
  return (
    <div className="sc-field">
      <label className="sc-label" htmlFor="busy-day">
        {S.busy.day}
      </label>
      <select
        id="busy-day"
        className="sc-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {S.busy.days.map((d, i) => (
          <option key={d} value={i + 1}>
            {d}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Times only. The form has no reason or note field (R-PRV-030 is enforced by the server). */
export function BusyForm({ busy, onAdd }: Props) {
  const [form, setForm] = useState<Form>(EMPTY);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const submit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    onAdd(form);
  };
  return (
    <form className="app-stack" onSubmit={submit}>
      <KindPicker kind={form.kind} onChange={(kind) => set({ kind })} />
      {form.kind === 'once' ? (
        <TextField
          label={S.busy.date}
          type="date"
          value={form.date}
          onChange={(e) => set({ date: e.target.value })}
        />
      ) : (
        <DayPicker value={form.weekday} onChange={(weekday) => set({ weekday })} />
      )}
      <TextField
        label={S.busy.start}
        type="time"
        value={form.start}
        onChange={(e) => set({ start: e.target.value })}
      />
      <TextField
        label={S.busy.end}
        type="time"
        value={form.end}
        onChange={(e) => set({ end: e.target.value })}
      />
      <Button type="submit" block disabled={busy}>
        {busy ? S.app.saving : S.busy.add}
      </Button>
    </form>
  );
}
