import { useState } from 'react';
import { DraftBanner } from '../app/DraftBanner';
import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button, NavBar, TextField } from '../ds';
import { failureText } from './EmailLinkSignIn';
import type { LinkScope, PhoneStep } from './email-link';
import { PhoneCode } from './PhoneCode';
import { SignInError, type AuthPort, type Session, type SignInFailure } from './session';
import { parseSdsuEmail } from './trial-email';

interface Props {
  readonly auth: AuthPort;
  readonly scope: LinkScope;
  readonly href: string;
  /** Called with the new session, after the address bar no longer holds the link. */
  readonly onSession: (s: Session) => void;
  /** Back to the first step ("Send a new link"). */
  readonly onRestart: () => void;
}

/** A dead link needs a new one; a mistyped address only needs another try. */
const needsNewLink = (f: SignInFailure): boolean =>
  f !== 'ADDRESS_MISMATCH' && f !== 'WRONG_ACCOUNT';

function useFinish(p: Props) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const [step, setStep] = useState<PhoneStep | undefined>(undefined);
  const finish = (typed: string) => {
    const address = parseSdsuEmail(typed);
    const link = p.auth.emailLink;
    if (address === undefined || link === undefined) return setFailure('ADDRESS_MISMATCH');
    setBusy(true);
    setFailure(undefined);
    link
      .finish(address, p.href, p.scope)
      .then((r) => (r.kind === 'done' ? p.onSession(r.session) : setStep(r)))
      .catch((e: unknown) => setFailure(e instanceof SignInError ? e.failure : 'FAILED'))
      .finally(() => setBusy(false));
  };
  return { busy, failure, step, finish };
}

function ConfirmForm({
  f,
  onRestart,
}: {
  readonly f: ReturnType<typeof useFinish>;
  readonly onRestart: () => void;
}) {
  const [email, setEmail] = useState('');
  return (
    <form
      className="app-stack"
      onSubmit={(e) => {
        e.preventDefault();
        f.finish(email);
      }}
      noValidate
    >
      <TextField
        label={S.signin.confirmEmail}
        type="email"
        name="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {f.failure === undefined ? null : <Notice kind="error">{failureText(f.failure)}</Notice>}
      <Button block type="submit" disabled={f.busy}>
        {f.busy ? S.signin.finishing : S.signin.finishButton}
      </Button>
      {f.failure !== undefined && needsNewLink(f.failure) ? (
        <Button block variant="secondary" onClick={onRestart}>
          {S.signin.newLink}
        </Button>
      ) : null}
    </form>
  );
}

/**
 * Email-link sign-in, step two (T2-017 §1 (a) 5-8). The address is never stored, so the person
 * always types it again; that also covers a link opened on another device. A used or old link, a
 * different address and a link opened while already signed in each have their own outcome.
 */
// @rule R-SEC-064
export function FinishSignIn(props: Props) {
  const f = useFinish(props);
  return (
    <>
      <NavBar title={S.signin.finishTitle} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <p className="sc-heading">{S.app.name}</p>
          {f.step === undefined ? (
            <ConfirmForm f={f} onRestart={props.onRestart} />
          ) : (
            <PhoneCode step={f.step} onSession={props.onSession} />
          )}
          <DraftBanner />
        </div>
      </main>
    </>
  );
}
