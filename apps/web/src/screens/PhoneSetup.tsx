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

/**
 * "Set up your phone code" (R-ACC-020): a host or coordinator adds a phone as a second factor.
 * The number goes to the sign-in provider only; this app never keeps it.
 */
// @rule R-ACC-020
export function PhoneSetup({ port, onSignOut }: Props) {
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
  const number = step === 'number';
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
            <form className="app-stack" onSubmit={submit} noValidate>
              {number ? null : (
                <p className="app-text" role="status">
                  {S.phone.sentTo}
                </p>
              )}
              <TextField
                key={step}
                label={number ? S.phone.number : S.phone.code}
                type={number ? 'tel' : 'text'}
                inputMode={number ? 'tel' : 'numeric'}
                autoComplete={number ? 'tel' : 'one-time-code'}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
              <Button block type="submit" disabled={busy}>
                {number ? S.phone.send : S.phone.confirm}
              </Button>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
