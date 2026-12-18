import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '../api/errors';
import type { Api } from '../api/client';
import { Notice } from './Notice';
import { S } from '../copy';
import { Button, NavBar } from '../ds';
import type { PhoneSetupPort } from '../auth/email-link';
import { PhoneSetup } from '../screens/PhoneSetup';
import { TrialNotice } from '../screens/TrialNotice';
import type { NoticeVars } from '../screens/trial-notice-model';

type Gate = 'checking' | 'open' | 'notice' | 'phone' | 'failed';

interface Props {
  readonly api: Api;
  readonly vars: NoticeVars | undefined;
  readonly phone: PhoneSetupPort | undefined;
  readonly onSignOut: () => void;
  readonly children: ReactNode;
}

/** Where the server says the person stands: the server alone decides (R-ACC-020, R-ACC-023). */
export function gateOf(error: unknown): Gate {
  if (!(error instanceof ApiError)) return 'open';
  if (error.code === 'TRIAL_NOTICE_REQUIRED') return 'notice';
  if (error.code === 'MFA_REQUIRED') return 'phone';
  return error.code === 'NETWORK' ? 'failed' : 'open';
}

/**
 * Stands between the sign-in and the dashboard in a trial org. One cheap call tells whether the
 * server wants the trial notice agreed or a phone code set up first; the screens that answer
 * those come before anything else is shown. Any other answer opens the app: its own screens
 * then show their own errors.
 */
// @rule R-ACC-020
export function TrialGate({ api, vars, phone, onSignOut, children }: Props) {
  const [gate, setGate] = useState<Gate>('checking');
  const probe = useCallback(() => {
    setGate('checking');
    api.prefs().then(
      () => setGate('open'),
      (e: unknown) => setGate(gateOf(e)),
    );
  }, [api]);
  useEffect(probe, [probe]);
  if (gate === 'open') return <>{children}</>;
  if (gate === 'notice')
    return (
      <TrialNotice
        vars={vars}
        agree={api.trialAcknowledge}
        onAgreed={probe}
        onDecline={onSignOut}
      />
    );
  if (gate === 'phone') return <PhoneSetup port={phone} onSignOut={onSignOut} />;
  return <Waiting failed={gate === 'failed'} retry={probe} />;
}

function Waiting({ failed, retry }: { readonly failed: boolean; readonly retry: () => void }) {
  return (
    <>
      <NavBar title={S.app.name} />
      <main id="main" className="sc-page">
        <div className="app-content">
          {failed ? (
            <>
              <Notice kind="error">{S.errors.NETWORK}</Notice>
              <Button block onClick={retry}>
                {S.signin.signInAgain}
              </Button>
            </>
          ) : (
            <p className="app-text" role="status">
              {S.trial.checking}
            </p>
          )}
        </div>
      </main>
    </>
  );
}
