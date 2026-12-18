import { useState } from 'react';
import { DraftBanner } from '../app/DraftBanner';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, NavBar, TextField } from '../ds';
import { LegalLinks, useLegalText } from '../screens/Legal';
import type { LinkScope } from './email-link';
import { type AuthPort, SignInError, type SignInFailure } from './session';
import { parseSdsuEmail, sendOutcome } from './trial-email';
import { useResendCountdown } from './use-countdown';

interface Props {
  readonly auth: AuthPort;
  readonly scope: LinkScope;
  readonly now: () => number;
  readonly notice?: 'expired' | 'inactive' | undefined;
}

/** What the person sees for a failed send: one fixed sentence per code, never the raw error. */
const sendFailureText = (f: SignInFailure): string => fmt(S.signin[f], { minutes: 15 });

/**
 * Email-link sign-in, step one (T2-017 §1 (a)): type the @sdsu.edu address, get a link. An address
 * that is not on the trial list gets exactly the same "check your inbox" screen as one that is
 * (R-SEC-063, checklist 46), so the screen never says who is a tester.
 */
// @rule R-SEC-063
export function EmailLinkSignIn({ auth, scope, now, notice }: Props) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | undefined>(undefined);
  const [sentAt, setSentAt] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const left = useResendCountdown(sentAt, now);
  const legal = useLegalText();
  const send = (address: string) => {
    setBusy(true);
    setFailure(undefined);
    const link = auth.emailLink;
    const done =
      link === undefined ? Promise.reject(new SignInError('FAILED')) : link.send(address, scope);
    done
      .then(
        () => 'sent' as const,
        (e: unknown) => sendOutcome(e instanceof SignInError ? e.failure : undefined),
      )
      .then((outcome) => {
        if (outcome === 'sent') {
          setSentTo(address);
          setSentAt(now());
        } else setFailure(outcome);
      })
      .finally(() => setBusy(false));
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const address = parseSdsuEmail(email);
    if (address === undefined) setFailure('WRONG_ACCOUNT');
    else send(address);
  };
  const title = scope === 'owner' ? S.signin.ownerTitle : S.signin.title;
  return (
    <>
      <NavBar title={title} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <p className="sc-heading">{S.app.name}</p>
          {notice === undefined ? null : <Notice kind="info">{S.signin[notice]}</Notice>}
          {sentTo === undefined ? (
            <form className="app-stack" onSubmit={submit} noValidate>
              <p className="app-text">{S.signin.intro}</p>
              <TextField
                label={S.signin.emailLabel}
                help={S.signin.trialLine}
                type="email"
                name="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              {failure === undefined ? null : (
                <Notice kind="error">{sendFailureText(failure)}</Notice>
              )}
              <Button block type="submit" disabled={busy}>
                {busy ? S.signin.sending : S.signin.sendLink}
              </Button>
            </form>
          ) : (
            <section className="app-stack" aria-labelledby="sent-h">
              <h2 className="sc-heading" id="sent-h">
                {S.signin.sentTitle}
              </h2>
              <p className="app-text" role="status">
                {fmt(S.signin.sent, { email: sentTo })}
              </p>
              {failure === undefined ? null : (
                <Notice kind="error">{sendFailureText(failure)}</Notice>
              )}
              <Button
                block
                variant="secondary"
                disabled={busy || left > 0}
                onClick={() => send(sentTo)}
              >
                {S.signin.resend}
              </Button>
              {left > 0 ? (
                <p className="app-muted">{fmt(S.signin.resendIn, { seconds: left })}</p>
              ) : null}
              <Button block variant="secondary" onClick={() => setSentTo(undefined)}>
                {S.signin.useDifferent}
              </Button>
            </section>
          )}
          <DraftBanner />
          <p className="app-muted">{legal.notice}</p>
          <LegalLinks />
        </div>
      </main>
    </>
  );
}
