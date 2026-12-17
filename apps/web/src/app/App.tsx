import { useEffect, useMemo, useState } from 'react';
import { createClient } from '../api/client';
import { ApiError } from '../api/errors';
import type { Transport } from '../api/transport';
import { NavBar } from '../ds';
import { SignIn } from '../auth/SignIn';
import { themeFor, type AuthPort, type Mode } from '../auth/session';
import { AppContext, type AppContextValue } from './ctx';
import { useHashPath } from './hooks';
import { isLegalPath, LegalPage, legalTitle, type LegalPath } from '../screens/Legal';
import { Screen } from './routes';
import { useSessionGuard, type EndNotice } from './session-guard';
import { Shell } from './Shell';

export interface AppDeps {
  readonly auth: AuthPort;
  readonly transport: Transport;
  readonly now?: () => number;
}

const MODE_KEY = 'scheduler.mode';

function initialMode(): Mode {
  const saved = window.localStorage.getItem(MODE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** An expired session on any call sends the person back to sign-in. */
function useApi(transport: Transport, now: () => number, end: (n: EndNotice) => void) {
  return useMemo(() => {
    const guarded: Transport = {
      call: (name, input) =>
        transport.call(name, input).catch((e: unknown) => {
          if (e instanceof ApiError && e.code === 'SESSION_EXPIRED') end('expired');
          throw e;
        }),
    };
    return createClient({ transport: guarded, now });
  }, [transport]);
}

function PublicLegal({ path }: { readonly path: LegalPath }) {
  return (
    <>
      <NavBar title={legalTitle[path]} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <LegalPage path={path} />
        </div>
      </main>
    </>
  );
}

export function App({ auth, transport, now = Date.now }: AppDeps) {
  const guard = useSessionGuard(auth, now);
  const [mode, setModeState] = useState<Mode>(initialMode);
  const path = useHashPath();
  const { session, end } = guard;
  const api = useApi(transport, now, end);
  useEffect(() => {
    document.documentElement.dataset['theme'] = themeFor(session?.themeId ?? 'default', mode);
  }, [session, mode]);
  if (session === null && isLegalPath(path)) return <PublicLegal path={path} />;
  if (session === null) {
    return (
      <SignIn
        onSignIn={async () => guard.start(await auth.signIn())}
        notice={guard.notice}
        onSignOut={() => auth.signOut()}
      />
    );
  }
  const setMode = (m: Mode) => {
    window.localStorage.setItem(MODE_KEY, m);
    setModeState(m);
  };
  const value: AppContextValue = {
    api,
    session,
    now,
    mode,
    setMode,
    signOut: () => end(undefined),
  };
  return (
    <AppContext.Provider value={value}>
      <Shell path={path} org={session.orgName}>
        <Screen path={path} />
      </Shell>
    </AppContext.Provider>
  );
}
