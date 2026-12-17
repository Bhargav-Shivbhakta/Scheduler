import { useState } from 'react';
import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button, NavBar } from '../ds';
import { SignInError, type SignInFailure } from './session';

interface Props {
  readonly onSignIn: () => Promise<void>;
  readonly notice: 'expired' | 'inactive' | undefined;
}

const failureText = (f: SignInFailure): string => S.signin[f];

export function SignIn({ onSignIn, notice }: Props) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SignInFailure | undefined>(undefined);
  const start = () => {
    setBusy(true);
    setFailure(undefined);
    onSignIn()
      .catch((e: unknown) => setFailure(e instanceof SignInError ? e.failure : 'FAILED'))
      .finally(() => setBusy(false));
  };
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
        </div>
      </main>
    </>
  );
}
