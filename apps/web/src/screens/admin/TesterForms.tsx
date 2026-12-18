import { useState } from 'react';
import type { Grant, Tester } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button, TextField } from '../../ds';
import type { ApiError } from '../../api/errors';
import { DateField } from './TempFields';
import { adminMessage } from './admin-errors';
import { useAdmin } from './parts';

const ROLE = S.admin.testers.roleNames as Readonly<Record<string, string>>;
const ROLES = ['worker', 'host', 'unit_admin'] as const;

/** One role per row of the grid; a tester may hold several, in the trial department. */
export function RolePicker(props: {
  readonly value: readonly Grant[];
  readonly unitId: string;
  readonly onChange: (g: readonly Grant[]) => void;
}) {
  const has = (r: string) => props.value.some((g) => g.role === r);
  const toggle = (r: (typeof ROLES)[number]) =>
    props.onChange(
      has(r)
        ? props.value.filter((g) => g.role !== r)
        : [...props.value, { unitId: props.unitId, role: r }],
    );
  return (
    <fieldset className="app-fieldset">
      <legend>{S.admin.testers.roles}</legend>
      {ROLES.map((r) => (
        <label key={r} className="app-check">
          <input type="checkbox" checked={has(r)} onChange={() => toggle(r)} />
          <span>{ROLE[r]}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Failure({ error }: { readonly error: ApiError | undefined }) {
  const { zone } = useAdmin();
  return error === undefined ? null : (
    <Notice kind="error">{adminMessage(error, 'default', { tz: zone })}</Notice>
  );
}

export function Invite(props: { readonly onClose: () => void; readonly onDone: () => void }) {
  const { api } = useApp();
  const online = useOnline();
  const act = useAction();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState('');
  const [grants, setGrants] = useState<readonly Grant[]>([{ unitId: 'u1', role: 'worker' }]);
  const go = () =>
    void act.run(async () => {
      await api.call('trialAdmin.add', { email: email.trim(), grants, consentRecordedAt: consent });
      props.onDone();
    });
  return (
    <Sheet title={S.admin.testers.invite} onClose={props.onClose}>
      <TextField
        label={S.admin.testers.email}
        type="email"
        autoComplete="off"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <DateField label={S.admin.testers.consent} value={consent} onChange={setConsent} />
      {consent === '' ? <p className="app-muted">{S.admin.testers.needConsent}</p> : null}
      <RolePicker value={grants} unitId="u1" onChange={setGrants} />
      <Failure error={act.error} />
      <Button
        disabled={email === '' || consent === '' || grants.length === 0 || act.busy || !online}
        onClick={go}
      >
        {act.busy ? S.admin.state.saving : S.admin.testers.invite}
      </Button>
      <Button variant="secondary" onClick={props.onClose}>
        {S.admin.temp.cancel}
      </Button>
    </Sheet>
  );
}

function Remove(props: {
  readonly name: string;
  readonly disabled: boolean;
  readonly onRemove: () => void;
}) {
  return (
    <>
      <p className="app-text">{fmt(S.admin.testers.removeConfirm, { name: props.name })}</p>
      <Button variant="destructive" disabled={props.disabled} onClick={props.onRemove}>
        {S.admin.testers.removeYes}
      </Button>
    </>
  );
}

export function Edit(props: {
  readonly t: Tester;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const { api } = useApp();
  const online = useOnline();
  const act = useAction();
  const [grants, setGrants] = useState<readonly Grant[]>(props.t.roles);
  const [confirming, setConfirming] = useState(false);
  const email = props.t.email;
  const go = (run: () => Promise<unknown>) =>
    void act.run(async () => {
      await run();
      props.onDone();
    });
  const save = () => go(() => api.call('trialAdmin.setRoles', { email, grants }));
  const remove = () => go(() => api.call('trialAdmin.remove', { email, erase: true }));
  return (
    <Sheet title={props.t.name} onClose={props.onClose}>
      <RolePicker value={grants} unitId="u1" onChange={setGrants} />
      <Failure error={act.error} />
      <Button disabled={act.busy || !online} onClick={save}>
        {S.admin.testers.grant}
      </Button>
      {confirming ? (
        <Remove name={props.t.name} disabled={act.busy || !online} onRemove={remove} />
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          {S.admin.testers.remove}
        </Button>
      )}
      <Button variant="secondary" onClick={props.onClose}>
        {S.admin.temp.cancel}
      </Button>
    </Sheet>
  );
}

/** A11: the platform owner's tester list for a trial organization (`#/owner/trial`, T2-017 section 3). */
