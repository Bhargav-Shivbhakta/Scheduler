import { useState } from 'react';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, TextField } from '../ds';
import type { PhoneStep } from './email-link';
import { SignInError, type Session, type SignInFailure } from './session';

interface Props {
  readonly step: PhoneStep;
  readonly onSession: (s: Session) => void;
}

/** The second sign-in step: a code texted to the phone on the account (R-ACC-020). */
export function PhoneCode({ step, onSession }: Props) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const run = (work: () => Promise<void>) => {
    setBusy(true);
    setFailure(undefined);
    work()
      .catch((e: unknown) => setFailure(e instanceof SignInError ? e.failure : 'FAILED'))
      .finally(() => setBusy(false));
  };
  return (
    <section className="app-stack" aria-labelledby="phone-h">
      <h2 className="sc-heading" id="phone-h">
        {S.signin.phoneTitle}
      </h2>
      {failure === undefined ? null : (
        <Notice kind="error">{fmt(S.signin[failure], { minutes: 15 })}</Notice>
      )}
      {sent ? (
        <form
          className="app-stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => onSession(await step.confirm(code.trim())));
          }}
        >
          <p className="app-text" role="status">
            {fmt(S.signin.phoneSent, { hint: step.hint })}
          </p>
          <TextField
            label={S.signin.phoneCode}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button block type="submit" disabled={busy}>
            {S.signin.phoneConfirm}
          </Button>
        </form>
      ) : (
        <Button
          block
          disabled={busy}
          onClick={() =>
            run(async () => {
              await step.sendCode();
              setSent(true);
            })
          }
        >
          {S.signin.phoneSend}
        </Button>
      )}
    </section>
  );
}
