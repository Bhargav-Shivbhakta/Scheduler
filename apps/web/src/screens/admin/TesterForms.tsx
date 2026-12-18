import { useState } from 'react';
import type { Grant, Tester, Unit } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button, TextField } from '../../ds';
import { DateField } from './TempFields';
import { Failure, RolePicker, UnitSelect } from './TesterParts';

/** The department and the roles for them, one department at a time. */
function GrantFields(props: {
  readonly units: readonly Unit[];
  readonly unitId: string;
  readonly onUnit: (id: string) => void;
  readonly grants: readonly Grant[];
  readonly onGrants: (g: readonly Grant[]) => void;
}) {
  return (
    <>
      <UnitSelect units={props.units} value={props.unitId} onChange={props.onUnit} />
      <RolePicker value={props.grants} unitId={props.unitId} onChange={props.onGrants} />
    </>
  );
}

function useInvite(units: readonly Unit[], onDone: () => void) {
  const { api } = useApp();
  const act = useAction();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState('');
  const [unitId, setUnitId] = useState(units[0]?.id ?? '');
  const [grants, setGrants] = useState<readonly Grant[]>([{ unitId, role: 'worker' }]);
  const [existing, setExisting] = useState(false);
  const go = () =>
    void act.run(async () => {
      const r = await api.call('trialAdmin.add', {
        email: email.trim(),
        grants,
        consentRecordedAt: consent,
      });
      if (r.existing) setExisting(true);
      else onDone();
    });
  const onUnit = (id: string) => {
    setUnitId(id);
    setGrants([]);
  };
  return {
    act,
    email,
    setEmail,
    consent,
    setConsent,
    unitId,
    onUnit,
    grants,
    setGrants,
    existing,
    go,
  };
}

export function Invite(props: {
  readonly units: readonly Unit[];
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const online = useOnline();
  const f = useInvite(props.units, props.onDone);
  const ready = f.email !== '' && f.consent !== '' && f.grants.length > 0;
  return (
    <Sheet title={S.admin.testers.invite} onClose={props.onClose}>
      <TextField
        label={S.admin.testers.email}
        type="email"
        autoComplete="off"
        value={f.email}
        onChange={(e) => f.setEmail(e.target.value)}
      />
      <DateField label={S.admin.testers.consent} value={f.consent} onChange={f.setConsent} />
      {f.consent === '' ? <p className="app-muted">{S.admin.testers.needConsent}</p> : null}
      <GrantFields
        units={props.units}
        unitId={f.unitId}
        onUnit={f.onUnit}
        grants={f.grants}
        onGrants={f.setGrants}
      />
      <Failure error={f.act.error} />
      {f.existing ? <Notice kind="info">{S.admin.testers.existing}</Notice> : null}
      <Button disabled={!ready || f.act.busy || !online} onClick={f.go}>
        {f.act.busy ? S.admin.state.saving : S.admin.testers.invite}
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

const flat = (t: Tester): readonly Grant[] =>
  t.roles.flatMap((u) => u.roles.map((role) => ({ unitId: u.unitId, role })));

function useEdit(t: Tester, onDone: () => void) {
  const { api } = useApp();
  const act = useAction();
  const [grants, setGrants] = useState<readonly Grant[]>(flat(t));
  const go = (run: () => Promise<unknown>) =>
    void act.run(async () => {
      await run();
      onDone();
    });
  const save = () => go(() => api.call('trialAdmin.setRoles', { email: t.email, grants }));
  const remove = () => go(() => api.call('trialAdmin.remove', { email: t.email, erase: true }));
  return { act, grants, setGrants, save, remove };
}

export function Edit(props: {
  readonly t: Tester;
  readonly units: readonly Unit[];
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const online = useOnline();
  const e = useEdit(props.t, props.onDone);
  const [unitId, setUnitId] = useState(props.t.roles[0]?.unitId ?? props.units[0]?.id ?? '');
  const [confirming, setConfirming] = useState(false);
  const off = e.act.busy || !online;
  return (
    <Sheet title={props.t.email} onClose={props.onClose}>
      <GrantFields
        units={props.units}
        unitId={unitId}
        onUnit={setUnitId}
        grants={e.grants}
        onGrants={e.setGrants}
      />
      <Failure error={e.act.error} />
      <Button disabled={off} onClick={e.save}>
        {S.admin.testers.grant}
      </Button>
      {confirming ? (
        <Remove name={props.t.email} disabled={off} onRemove={e.remove} />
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
