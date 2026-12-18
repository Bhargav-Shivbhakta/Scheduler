import { useState } from 'react';
import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button, NavBar, TextField } from '../ds';
import type { PhoneSetupPort } from '../auth/email-link';

interface Props {
  readonly port: PhoneSetupPort | undefined;
  /** After the phone is enrolled the person signs in again so the code counts. */
  readonly onSignOut: () => void;
}

type Step = 'number' | 'code' | 'done';

function usePhoneSteps(port: PhoneSetupPort | undefined) {
  const [step, setStep] = useState<Step>('number');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = (work: () => Promise<void>, next: Step) => {
    setBusy(true);
    setFailed(false);
    work()
      .then(() => {
        setValue('');
        setStep(next);
      })
      .catch(() => setFailed(true))
      .finally(() => setBusy(false));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (port === undefined) return setFailed(true);
    if (step === 'number') run(() => port.sendCode(value.trim()), 'code');
    else run(() => port.confirm(value.trim()), 'done');
  };
  return { step, value, busy, failed, setValue, submit };
}

/**
 * "Set up your phone code" (R-ACC-020): a host or coordinator adds a phone as a second factor.
 * The number goes to the sign-in provider only; this app never keeps it.
 */
// @rule R-ACC-020
export function PhoneSetup({ port, onSignOut }: Props) {
  const { step, value, busy, failed, setValue, submit } = usePhoneSteps(port);
  return (
    <>
      <NavBar title={S.phone.title} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <p className="app-text">{S.phone.intro}</p>
          {failed ? <Notice kind="error">{S.phone.failed}</Notice> : null}
          {step === 'done' ? (
            <>
              <p className="app-text" role="status">
                {S.phone.done}
              </p>
              <Button block onClick={onSignOut}>
                {S.phone.signInAgain}
              </Button>
            </>
          ) : (
            <PhoneForm step={step} value={value} busy={busy} setValue={setValue} submit={submit} />
          )}
        </div>
      </main>
    </>
  );
}

function PhoneForm(p: {
  readonly step: Step;
  readonly value: string;
  readonly busy: boolean;
  readonly setValue: (v: string) => void;
  readonly submit: (e: React.FormEvent) => void;
}) {
  const number = p.step === 'number';
  return (
    <form className="app-stack" onSubmit={p.submit} noValidate>
      {number ? null : (
        <p className="app-text" role="status">
          {S.phone.sentTo}
        </p>
      )}
      <TextField
        key={p.step}
        label={number ? S.phone.number : S.phone.code}
        type={number ? 'tel' : 'text'}
        inputMode={number ? 'tel' : 'numeric'}
        autoComplete={number ? 'tel' : 'one-time-code'}
        value={p.value}
        onChange={(e) => p.setValue(e.target.value)}
      />
      <Button block type="submit" disabled={p.busy}>
        {number ? S.phone.send : S.phone.confirm}
      </Button>
    </form>
  );
}
