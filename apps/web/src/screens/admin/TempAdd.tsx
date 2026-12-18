import { useState } from 'react';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { todayIn } from '../../api/week';
import { adminMessage } from './admin-errors';
import { calendarDate, zoneName } from './admin-model';
import { useAdmin } from './parts';
import type { ApiError } from '../../api/errors';
import { Fields, type Form } from './TempFields';
import { useTermEnd } from './TermLimit';

function payload(unitPath: string, f: Form) {
  return {
    unitPath,
    email: f.email.trim(),
    startsOn: f.start,
    endsOn: f.end,
    gradingMinutesPerWeek: 0,
    hrHireConfirmed: true,
  } as const;
}

function Attest(props: {
  readonly unit: string;
  readonly value: boolean;
  readonly ready: boolean;
  readonly onChange: (v: boolean) => void;
}) {
  return (
    <>
      <label className="app-check">
        <input
          type="checkbox"
          checked={props.value}
          onChange={(e) => props.onChange(e.target.checked)}
        />
        <span>{fmt(S.admin.temp.hrAttest, { product: S.app.name, unit: props.unit })}</span>
      </label>
      {props.ready ? null : <p className="app-muted">{S.admin.temp.needAttest}</p>}
    </>
  );
}

function Failure(props: { readonly error: ApiError | undefined; readonly unit: string }) {
  const { zone } = useAdmin();
  if (props.error === undefined) return null;
  return (
    <Notice kind="error">{adminMessage(props.error, 'add', { tz: zone, unit: props.unit })}</Notice>
  );
}

function Confirm(props: {
  readonly form: Form;
  readonly unit: string;
  readonly busy: boolean;
  readonly online: boolean;
  readonly onSend: () => void;
}) {
  const { zone } = useAdmin();
  const { form, unit } = props;
  const text = fmt(S.admin.temp.confirm, {
    email: form.email,
    unit,
    start: calendarDate(form.start),
    end: calendarDate(form.end),
    zone: zoneName(form.end, zone),
  });
  return (
    <>
      <p className="app-text">{text}</p>
      <Button disabled={props.busy || !props.online} onClick={props.onSend}>
        {props.busy ? S.admin.state.saving : S.admin.temp.confirmButton}
      </Button>
    </>
  );
}

/** Add a temporary ISA after the HR attestation (L14-1). The end date can never pass the term's last day (P-68). */
export function TempAdd(props: {
  readonly unitPath: string;
  readonly unit: string;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const { api, now } = useApp();
  const online = useOnline();
  const act = useAction();
  const today = todayIn(now(), useAdmin().zone);
  const [form, setForm] = useState<Form>({ email: '', start: today, end: '' });
  const [attest, setAttest] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const limit = useTermEnd(act.error?.details.latest);
  const ready = form.email !== '' && form.end !== '' && attest;
  const send = () =>
    void act.run(async () => {
      await api.call('access.addTemporary', payload(props.unitPath, form));
      props.onDone();
    });
  const change = (f: Form) => (setForm(f), setConfirming(false));
  return (
    <Sheet title={S.admin.temp.add} onClose={props.onClose}>
      <Fields form={form} today={today} limit={limit} onChange={change} />
      <Attest unit={props.unit} value={attest} ready={ready} onChange={setAttest} />
      <Failure error={act.error} unit={props.unit} />
      {confirming ? (
        <Confirm form={form} unit={props.unit} busy={act.busy} online={online} onSend={send} />
      ) : (
        <Button disabled={!ready || !online} onClick={() => setConfirming(true)}>
          {S.admin.temp.add}
        </Button>
      )}
      <Button variant="secondary" onClick={props.onClose}>
        {S.admin.temp.cancel}
      </Button>
    </Sheet>
  );
}
