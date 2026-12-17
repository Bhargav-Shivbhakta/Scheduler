import { useState } from 'react';
import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button, NavBar } from '../ds';
import { DraftBanner } from '../app/DraftBanner';
import { LegalLinks, useLegalText } from '../screens/Legal';
import { SignInOutcome } from './SignInOutcome';
import { SignInError, type SignInFailure } from './session';

interface Props {
  readonly onSignIn: () => Promise<void>;
  readonly notice: 'expired' | 'inactive' | undefined;
  /** Ends the university sign-in that did not lead to a dashboard. */
  readonly onSignOut: () => void;
}

const failureText = (f: SignInFailure): string => S.signin[f];

export function SignIn({ onSignIn, notice, onSignOut }: Props) {
  const legal = useLegalText();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const start = () => {
    setBusy(true);
    setFailure(undefined);
    onSignIn()
      .catch((e: unknown) => setFailure(e instanceof SignInError ? e.failure : 'FAILED'))
      .finally(() => setBusy(false));
  };
  if (failure === 'NOT_ON_ROSTER' || failure === 'WRONG_ACCOUNT') {
    const leave = () => {
      onSignOut();
      setFailure(undefined);
    };
    return <SignInOutcome failure={failure} busy={busy} onSignOut={leave} onSignInAgain={start} />;
  }
  return (
    <>
      <NavBar title={S.signin.title} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <p className="sc-heading">{S.app.name}</p>
          <p className="app-text">{S.signin.intro}</p>
          {notice === undefined ? null : <Notice kind="info">{S.signin[notice]}</Notice>}
          {failure === undefined ? null : <Notice kind="error">{failureText(failure)}</Notice>}
          <Button block onClick={start} disabled={busy}>
            {busy ? S.signin.working : S.signin.button}
          </Button>
          <DraftBanner />
          <p className="app-muted">{legal.notice}</p>
          <LegalLinks />
        </div>
      </main>
    </>
  );
}
