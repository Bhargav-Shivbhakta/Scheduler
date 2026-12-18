import { useState } from 'react';
import { DraftBanner } from '../app/DraftBanner';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, NavBar, TextField } from '../ds';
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

/** Where a failed finish lets the person go: a new link for a dead one, the same form for a typo. */
const needsNewLink = (f: SignInFailure): boolean =>
  f !== 'ADDRESS_MISMATCH' && f !== 'WRONG_ACCOUNT';

/**
 * Email-link sign-in, step two (T2-017 §1 (a) 5-8). The address is never stored, so the person
 * always types it again; that also covers a link opened on another device. A used or old link, a
 * different address and a link opened while already signed in each have their own outcome.
 */
// @rule R-SEC-064
export function FinishSignIn({ auth, scope, href, onSession, onRestart }: Props) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const [step, setStep] = useState<PhoneStep | undefined>(undefined);
  const link = auth.emailLink;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const address = parseSdsuEmail(email);
    if (address === undefined || link === undefined) {
      setFailure('ADDRESS_MISMATCH');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    link
      .finish(address, href, scope)
      .then((r) => (r.kind === 'done' ? onSession(r.session) : setStep(r)))
      .catch((err: unknown) => setFailure(err instanceof SignInError ? err.failure : 'FAILED'))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <NavBar title={S.signin.finishTitle} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <p className="sc-heading">{S.app.name}</p>
          {step === undefined ? (
            <form className="app-stack" onSubmit={submit} noValidate>
              <TextField
                label={S.signin.confirmEmail}
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {failure === undefined ? null : (
                <Notice kind="error">{fmt(S.signin[failure], { minutes: 15 })}</Notice>
              )}
              <Button block type="submit" disabled={busy}>
                {busy ? S.signin.finishing : S.signin.finishButton}
              </Button>
              {failure !== undefined && needsNewLink(failure) ? (
                <Button block variant="secondary" onClick={onRestart}>
                  {S.signin.newLink}
                </Button>
              ) : null}
            </form>
          ) : (
            <PhoneCode step={step} onSession={onSession} />
          )}
          <DraftBanner />
        </div>
      </main>
    </>
  );
}
