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
export const failureText = (f: SignInFailure): string =>
  f === 'NOT_ON_ROSTER'
    ? S.signin.trialNOT_ON_ROSTER
    : f === 'ORG_INACTIVE'
      ? S.signin.trialORG_INACTIVE
      : fmt(S.signin[f], { minutes: 15 });

interface Sender {
  readonly busy: boolean;
  readonly failure: SignInFailure | undefined;
  readonly sentTo: string | undefined;
  readonly sentAt: number | undefined;
  readonly send: (address: string) => void;
  readonly fail: (f: SignInFailure) => void;
  readonly reset: () => void;
}

function useSender(auth: AuthPort, scope: LinkScope, now: () => number): Sender {
  const [sentTo, setSentTo] = useState<string | undefined>(undefined);
  const [sentAt, setSentAt] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const send = (address: string) => {
    setBusy(true);
    setFailure(undefined);
    const link = auth.emailLink;
    const call =
      link === undefined ? Promise.reject(new SignInError('FAILED')) : link.send(address, scope);
    call
      .then(
        () => undefined,
        (e: unknown) => (e instanceof SignInError ? e.failure : 'FAILED'),
      )
      .then((code) => sendOutcome(code))
      .then((out) => {
        if (out !== 'sent') return setFailure(out);
        setSentTo(address);
        setSentAt(now());
      })
      .finally(() => setBusy(false));
  };
  return {
    busy,
    failure,
    sentTo,
    sentAt,
    send,
    fail: setFailure,
    reset: () => setSentTo(undefined),
  };
}

function AddressForm({ s }: { readonly s: Sender }) {
  const [email, setEmail] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const address = parseSdsuEmail(email);
    if (address === undefined) s.fail('WRONG_ACCOUNT');
    else s.send(address);
  };
  return (
    <form className="app-stack" onSubmit={submit} noValidate>
      <p className="app-text">{S.signin.trialIntro}</p>
      <TextField
        label={S.signin.emailLabel}
        help={S.signin.trialLine}
        type="email"
        name="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      {s.failure === undefined ? null : <Notice kind="error">{failureText(s.failure)}</Notice>}
      <Button block type="submit" disabled={s.busy}>
        {s.busy ? S.signin.sending : S.signin.sendLink}
      </Button>
    </form>
  );
}

function SentPanel({
  s,
  address,
  now,
}: {
  readonly s: Sender;
  readonly address: string;
  readonly now: () => number;
}) {
  const left = useResendCountdown(s.sentAt, now);
  return (
    <section className="app-stack" aria-labelledby="sent-h">
      <h2 className="sc-heading" id="sent-h">
        {S.signin.sentTitle}
      </h2>
      <p className="app-text" role="status">
        {fmt(S.signin.sent, { email: address })}
      </p>
      {s.failure === undefined ? null : <Notice kind="error">{failureText(s.failure)}</Notice>}
      <Button
        block
        variant="secondary"
        disabled={s.busy || left > 0}
        onClick={() => s.send(address)}
      >
        {S.signin.resend}
      </Button>
      {left > 0 ? <p className="app-muted">{fmt(S.signin.resendIn, { seconds: left })}</p> : null}
      <Button block variant="secondary" onClick={s.reset}>
        {S.signin.useDifferent}
      </Button>
    </section>
  );
}

/**
 * Email-link sign-in, step one (T2-017 §1 (a)): type the @sdsu.edu address, get a link. An address
 * that is not on the trial list gets exactly the same "check your inbox" screen as one that is
 * (R-SEC-063, checklist 46), so the screen never says who is a tester.
 */
// @rule R-SEC-063
export function EmailLinkSignIn({ auth, scope, now, notice }: Props) {
  const s = useSender(auth, scope, now);
  const legal = useLegalText();
  return (
    <>
      <NavBar title={scope === 'owner' ? S.signin.ownerTitle : S.signin.title} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <p className="sc-heading">{S.app.name}</p>
          {notice === undefined ? null : <Notice kind="info">{S.signin[notice]}</Notice>}
          {s.sentTo === undefined ? (
            <AddressForm s={s} />
          ) : (
            <SentPanel s={s} address={s.sentTo} now={now} />
          )}
          <DraftBanner />
          <p className="app-muted">{legal.notice}</p>
          <LegalLinks />
        </div>
      </main>
    </>
  );
}
