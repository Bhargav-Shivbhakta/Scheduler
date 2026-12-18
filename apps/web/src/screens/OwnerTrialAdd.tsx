import { useState } from 'react';
import type { Api } from '../api/client';
import { Notice } from '../app/Notice';
import { useAction } from '../app/hooks';
import { S } from '../copy';
import { Button, TextField } from '../ds';
import { parseSdsuEmail } from '../auth/trial-email';
import type { GateItem, TrialRole } from '../api/types';

const ROLES: readonly [TrialRole, string][] = [
  ['worker', S.trial.owner.roleWorker],
  ['host', S.trial.owner.roleHost],
  ['unit_admin', S.trial.owner.roleAdmin],
];

interface AddValues {
  readonly email: string;
  readonly unit: string;
  readonly role: TrialRole;
  readonly consent: string;
}

function Fields({ v, set }: { v: AddValues; set: (p: Partial<AddValues>) => void }) {
  return (
    <>
      <TextField
        label={S.trial.owner.email}
        type="email"
        value={v.email}
        onChange={(e) => set({ email: e.target.value })}
      />
      <TextField
        label={S.trial.owner.unit}
        value={v.unit}
        onChange={(e) => set({ unit: e.target.value })}
      />
      <div className="sc-field">
        <label className="sc-label" htmlFor="add-role">
          {S.trial.owner.role}
        </label>
        <select
          id="add-role"
          className="sc-input"
          value={v.role}
          onChange={(e) => set({ role: e.target.value as TrialRole })}
        >
          {ROLES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <TextField
        label={S.trial.owner.consent}
        type="date"
        value={v.consent}
        onChange={(e) => set({ consent: e.target.value })}
      />
    </>
  );
}

/** Adds one tester after the owner has their written consent (R-ACC-021). */
export function AddTester({ api, onDone }: { readonly api: Api; readonly onDone: () => void }) {
  const [v, setV] = useState<AddValues>({ email: '', unit: '', role: 'worker', consent: '' });
  const set = (p: Partial<AddValues>) => setV((o) => ({ ...o, ...p }));
  const { email, unit, role, consent } = v;
  const [result, setResult] = useState<string | undefined>(undefined);
  const act = useAction();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const address = parseSdsuEmail(email);
    if (address === undefined) return setResult(S.signin.WRONG_ACCOUNT);
    void act
      .run(() =>
        api.trialAdd({
          email: address,
          grants: [{ unitId: unit.trim(), role }],
          consentRecordedAt: consent,
        }),
      )
      .then((out) => {
        if (out === undefined) return;
        setResult(out.existing ? S.trial.owner.existing : S.trial.owner.added);
        set({ email: '' });
        onDone();
      });
  };
  return (
    <form className="app-stack" onSubmit={submit} noValidate aria-labelledby="add-h">
      <h2 className="sc-heading" id="add-h">
        {S.trial.owner.addTitle}
      </h2>
      <Fields v={v} set={set} />
      {act.error === undefined ? null : <Notice kind="error">{act.error.message}</Notice>}
      {result === undefined ? null : <Notice kind="info">{result}</Notice>}
      <Button block type="submit" disabled={act.busy}>
        {S.trial.owner.add}
      </Button>
    </form>
  );
}

const GATE: readonly [GateItem, string][] = [
  ['chairNotifiedAt', S.trial.owner.chair],
  ['shadowConfirmedAt', S.trial.owner.shadow],
];

/** The two dates the start checklist needs from the owner (gate items 3 and 4). */
export function GateDates({ api }: { readonly api: Api }) {
  const [dates, setDates] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const act = useAction();
  return (
    <section className="app-stack" aria-labelledby="gate-h">
      <h2 className="sc-heading" id="gate-h">
        {S.trial.owner.gateTitle}
      </h2>
      {GATE.map(([item, label]) => (
        <form
          key={item}
          className="app-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void act
              .run(() => api.trialGateDate({ item, date: dates[item] ?? '' }))
              .then((o) => setSaved(o !== undefined));
          }}
        >
          <TextField
            label={label}
            type="date"
            value={dates[item] ?? ''}
            onChange={(e) => setDates({ ...dates, [item]: e.target.value })}
          />
          <Button type="submit" variant="secondary" disabled={act.busy}>
            {S.trial.owner.saveDate}
          </Button>
        </form>
      ))}
      {act.error === undefined ? null : <Notice kind="error">{act.error.message}</Notice>}
      {saved ? <Notice kind="ok">{S.trial.owner.saved}</Notice> : null}
    </section>
  );
}
