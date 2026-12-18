import { useEffect, useMemo, useState } from 'react';
import { createClient } from '../api/client';
import { ApiError } from '../api/errors';
import type { Transport } from '../api/transport';
import { NavBar } from '../ds';
import { SignIn } from '../auth/SignIn';
import { themeFor, type AuthPort, type Mode } from '../auth/session';
import { AppContext, useApp, type AppContextValue } from './ctx';
import { noPush, useDeviceRegistration, type PushPort } from './device';
import { useHashPath } from './hooks';
import { isLegalPath, LegalPage, legalTitle, type LegalPath } from '../screens/Legal';
import { OrgProvider, type OrgConfig } from './org';
import { DraftBanner } from './DraftBanner';
import { Screen } from './routes';
import { homeFor, lastRole } from './role';
import type { Role } from '../api/types';
import { rememberReturn, takeReturn } from './return-to';
import { useSessionGuard, type EndNotice } from './session-guard';
import { Shell } from './Shell';

export interface AppDeps {
  readonly auth: AuthPort;
  readonly transport: Transport;
  readonly now?: () => number;
  readonly push?: PushPort;
  /** The organization's own configuration, known before sign-in (T-57). */
  readonly org: OrgConfig;
}

const MODE_KEY = 'scheduler.mode';

function initialMode(): Mode {
  const saved = window.localStorage.getItem(MODE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Light or dark, remembered on this device (a preference, not a record). */
function useModePreference(): readonly [Mode, (m: Mode) => void] {
  const [mode, setModeState] = useState<Mode>(initialMode);
  const setMode = (m: Mode) => {
    window.localStorage.setItem(MODE_KEY, m);
    setModeState(m);
  };
  return [mode, setMode];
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

/** A signed-out visit to an inner page (a notice link) is remembered in memory and used once. */
function useReturnTo(signedIn: boolean): void {
  useEffect(() => {
    if (!signedIn) {
      rememberReturn(window.location.hash);
      return;
    }
    const back = takeReturn();
    if (back !== undefined && window.location.hash !== back) window.location.hash = back;
  }, [signedIn]);
}

/** A person with both roles starts where they were last (blank address only; T-69). */
function useStartRole(signedIn: boolean, roles: readonly Role[] | undefined): void {
  useEffect(() => {
    const blank = ['', '#', '#/'].includes(window.location.hash);
    if (signedIn && roles !== undefined && blank) window.location.hash = homeFor(roles, lastRole());
  }, [signedIn]);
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
      <footer className="app-footer">
        <DraftBanner />
      </footer>
    </>
  );
}

/** Runs once per signed-in start: the device registers its current push token again. */
function DeviceRegistration() {
  const { api, push } = useApp();
  useDeviceRegistration(api, push);
  return null;
}

export function App({ org, ...deps }: AppDeps) {
  return (
    <OrgProvider org={org}>
      <AppInner {...deps} />
    </OrgProvider>
  );
}

function AppInner({ auth, transport, now = Date.now, push = noPush }: Omit<AppDeps, 'org'>) {
  const guard = useSessionGuard(auth, now);
  const [mode, setMode] = useModePreference();
  const path = useHashPath();
  const { session, end } = guard;
  const api = useApi(transport, now, end);
  useEffect(() => {
    document.documentElement.dataset['theme'] = themeFor(session?.themeId ?? 'default', mode);
  }, [session, mode]);
  useReturnTo(session !== null);
  useStartRole(session !== null, session?.roles);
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
  const value: AppContextValue = {
    api,
    session,
    now,
    push,
    mode,
    setMode,
    signOut: () => end(undefined),
  };
  return (
    <AppContext.Provider value={value}>
      <DeviceRegistration />
      <Shell path={path} org={session.orgName} roles={session.roles} trial={session.trial}>
        <Screen path={path} />
      </Shell>
    </AppContext.Provider>
  );
}
