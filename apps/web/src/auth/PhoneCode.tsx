import { useState } from 'react';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, TextField } from '../ds';
import { failureText } from './EmailLinkSignIn';
import type { PhoneStep } from './email-link';
import { SignInError, type Session, type SignInFailure } from './session';

interface Props {
  readonly step: PhoneStep;
  readonly onSession: (s: Session) => void;
}

function useRun() {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const run = (work: () => Promise<void>) => {
    setBusy(true);
    setFailure(undefined);
    work()
      .catch((e: unknown) => setFailure(e instanceof SignInError ? e.failure : 'FAILED'))
      .finally(() => setBusy(false));
  };
  return { busy, failure, run };
}

function CodeForm({ step, onSession, r }: Props & { readonly r: ReturnType<typeof useRun> }) {
  const [code, setCode] = useState('');
  return (
    <form
      className="app-stack"
      onSubmit={(e) => {
        e.preventDefault();
        r.run(async () => onSession(await step.confirm(code.trim())));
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
      <Button block type="submit" disabled={r.busy}>
        {S.signin.phoneConfirm}
      </Button>
    </form>
  );
}

/** The second sign-in step: a code texted to the phone on the account (R-ACC-020). */
export function PhoneCode({ step, onSession }: Props) {
  const [sent, setSent] = useState(false);
  const r = useRun();
  const send = () =>
    r.run(async () => {
      await step.sendCode();
      setSent(true);
    });
  return (
    <section className="app-stack" aria-labelledby="phone-h">
      <h2 className="sc-heading" id="phone-h">
        {S.signin.phoneTitle}
      </h2>
      {r.failure === undefined ? null : <Notice kind="error">{failureText(r.failure)}</Notice>}
      {sent ? (
        <CodeForm step={step} onSession={onSession} r={r} />
      ) : (
        <Button block disabled={r.busy} onClick={send}>
          {S.signin.phoneSend}
        </Button>
      )}
    </section>
  );
}
